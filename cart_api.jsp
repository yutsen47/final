
<%@ page import="java.sql.*" %>
<%@ page import="java.util.*" %>
<%@ page import="java.util.regex.*" %>
<%@ page import="java.io.*" %>

<%@ page contentType="application/json; charset=UTF-8" pageEncoding="UTF-8" %>

<%!
    private static final String DB_URL =
        "jdbc:mysql://localhost:3306/night_store?useUnicode=true&characterEncoding=UTF-8&serverTimezone=Asia/Taipei";

    private static final String DB_USER = "root";
    private static final String DB_PASSWORD = "1234";


    // JSON 字串特殊字元處理
    private String escapeJson(String value) {
        if (value == null) return "";

        return value.replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\n", "\\n")
                    .replace("\r", "\\r")
                    .replace("\t", "\\t");
    }


    // 從 JSON 讀取整數
    private int getJsonInt(String json, String key) {

        if (json == null || json.isEmpty()) {
            throw new IllegalArgumentException("請求資料為空");
        }

        String regex =
            "\"" + Pattern.quote(key) + "\"\\s*:\\s*(-?\\d+)";

        Matcher matcher = Pattern.compile(regex).matcher(json);

        if (!matcher.find()) {
            throw new IllegalArgumentException("缺少欄位：" + key);
        }

        return Integer.parseInt(matcher.group(1));
    }
%>


<%
request.setCharacterEncoding("UTF-8");

String action = request.getParameter("action");

Integer userId = (Integer) session.getAttribute("userId");


// 檢查登入狀態
if (userId == null) {
    out.print("{\"success\":false,\"message\":\"請先登入\"}");
    return;
}


// 檢查操作類型
if (action == null) {
    out.print("{\"success\":false,\"message\":\"缺少操作類型\"}");
    return;
}


// 讀取 JSON Request Body
String requestBody = "";

if (!"list".equals(action)) {

    StringBuilder bodyBuilder = new StringBuilder();

    try (BufferedReader reader = request.getReader()) {
        String line;

        while ((line = reader.readLine()) != null) {
            bodyBuilder.append(line);
        }
    }

    requestBody = bodyBuilder.toString();
}


try {

    Class.forName("com.mysql.cj.jdbc.Driver");

    try (Connection conn = DriverManager.getConnection(
            DB_URL, DB_USER, DB_PASSWORD)) {


        // ==================================
        // 讀取購物車
        // ==================================
        if ("list".equals(action)) {

            String sql =
                "SELECT c.id, c.product_id, c.quantity, " +
                "p.name, p.price, p.image, p.stock " +
                "FROM cart_items c " +
                "JOIN products p ON c.product_id = p.id " +
                "WHERE c.user_id = ? ORDER BY c.id DESC";

            StringBuilder json = new StringBuilder();

            json.append("{\"success\":true,\"items\":[");

            try (PreparedStatement ps = conn.prepareStatement(sql)) {

                ps.setInt(1, userId);

                try (ResultSet rs = ps.executeQuery()) {

                    boolean first = true;

                    while (rs.next()) {

                        if (!first) json.append(",");

                        first = false;

                        json.append("{")
                            .append("\"id\":").append(rs.getInt("id")).append(",")
                            .append("\"product_id\":").append(rs.getInt("product_id")).append(",")
                            .append("\"name\":\"").append(escapeJson(rs.getString("name"))).append("\",")
                            .append("\"price\":").append(rs.getBigDecimal("price")).append(",")
                            .append("\"img\":\"").append(escapeJson(rs.getString("image"))).append("\",")
                            .append("\"quantity\":").append(rs.getInt("quantity")).append(",")
                            .append("\"stock\":").append(rs.getInt("stock"))
                            .append("}");
                    }
                }
            }

            json.append("]}");

            out.print(json.toString());
            return;
        }


        // ==================================
        // 新增商品至購物車
        // ==================================
        else if ("add".equals(action)) {

            int productId = getJsonInt(requestBody, "product_id");

            int quantity = getJsonInt(requestBody, "quantity");


            if (productId <= 0 || quantity < 1) {

                out.print("{\"success\":false,\"message\":\"商品編號或數量錯誤\"}");
                return;
            }


            conn.setAutoCommit(false);

            try {

                int stock;

                String productSql =
                    "SELECT stock FROM products WHERE id = ? FOR UPDATE";


                try (PreparedStatement ps = conn.prepareStatement(productSql)) {

                    ps.setInt(1, productId);

                    try (ResultSet rs = ps.executeQuery()) {

                        if (!rs.next()) {

                            conn.rollback();

                            out.print("{\"success\":false,\"message\":\"商品不存在\"}");
                            return;
                        }

                        stock = rs.getInt("stock");
                    }
                }


                int oldQuantity = 0;

                String checkSql =
                    "SELECT quantity FROM cart_items " +
                    "WHERE user_id = ? AND product_id = ? FOR UPDATE";


                try (PreparedStatement ps = conn.prepareStatement(checkSql)) {

                    ps.setInt(1, userId);
                    ps.setInt(2, productId);

                    try (ResultSet rs = ps.executeQuery()) {

                        if (rs.next()) {
                            oldQuantity = rs.getInt("quantity");
                        }
                    }
                }


                // 檢查庫存
                if (oldQuantity + quantity > stock) {

                    conn.rollback();

                    out.print("{\"success\":false,\"message\":\"商品庫存不足\"}");
                    return;
                }


                // 已存在購物車：增加數量
                if (oldQuantity > 0) {

                    String updateSql =
                        "UPDATE cart_items SET quantity = quantity + ?, " +
                        "updated_at = CURRENT_TIMESTAMP " +
                        "WHERE user_id = ? AND product_id = ?";


                    try (PreparedStatement ps = conn.prepareStatement(updateSql)) {

                        ps.setInt(1, quantity);
                        ps.setInt(2, userId);
                        ps.setInt(3, productId);

                        ps.executeUpdate();
                    }

                }

                // 尚未加入購物車：新增資料
                else {

                    String insertSql =
                        "INSERT INTO cart_items (user_id, product_id, quantity) " +
                        "VALUES (?, ?, ?)";


                    try (PreparedStatement ps = conn.prepareStatement(insertSql)) {

                        ps.setInt(1, userId);
                        ps.setInt(2, productId);
                        ps.setInt(3, quantity);

                        ps.executeUpdate();
                    }
                }


                conn.commit();

                out.print("{\"success\":true,\"message\":\"已加入購物車\"}");
                return;


            } catch (Exception ex) {

                conn.rollback();

                throw ex;

            } finally {

                conn.setAutoCommit(true);
            }
        }


        // ==================================
        // 修改購物車數量
        // ==================================
        else if ("update".equals(action)) {

            int cartId = getJsonInt(requestBody, "id");

            int quantity = getJsonInt(requestBody, "quantity");


            if (cartId <= 0 || quantity < 1) {

                out.print("{\"success\":false,\"message\":\"商品編號或數量錯誤\"}");
                return;
            }


            String sql =
                "UPDATE cart_items c " +
                "JOIN products p ON c.product_id = p.id " +
                "SET c.quantity = ?, c.updated_at = CURRENT_TIMESTAMP " +
                "WHERE c.id = ? AND c.user_id = ? AND p.stock >= ?";


            try (PreparedStatement ps = conn.prepareStatement(sql)) {

                ps.setInt(1, quantity);
                ps.setInt(2, cartId);
                ps.setInt(3, userId);
                ps.setInt(4, quantity);

                int affected = ps.executeUpdate();


                if (affected == 0) {

                    out.print("{\"success\":false,\"message\":\"商品不存在或庫存不足\"}");
                    return;
                }
            }


            out.print("{\"success\":true,\"message\":\"數量已更新\"}");
            return;
        }


        // ==================================
        // 刪除購物車商品
        // ==================================
        else if ("remove".equals(action)) {

            int cartId = getJsonInt(requestBody, "id");


            if (cartId <= 0) {

                out.print("{\"success\":false,\"message\":\"商品編號錯誤\"}");
                return;
            }


            String sql =
                "DELETE FROM cart_items WHERE id = ? AND user_id = ?";


            try (PreparedStatement ps = conn.prepareStatement(sql)) {

                ps.setInt(1, cartId);
                ps.setInt(2, userId);

                int affected = ps.executeUpdate();


                if (affected == 0) {

                    out.print("{\"success\":false,\"message\":\"找不到購物車商品\"}");
                    return;
                }
            }


            out.print("{\"success\":true,\"message\":\"商品已移除\"}");
            return;
        }


        // ==================================
        // 不支援的操作
        // ==================================
        else {

            out.print("{\"success\":false,\"message\":\"不支援的操作\"}");
            return;
        }
    }


} catch (Exception e) {

    application.log("cart_api.jsp 發生錯誤", e);

    out.print("{\"success\":false,\"message\":\"購物車操作失敗\"}");
}
%>
