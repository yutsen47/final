
<%@ page contentType="application/json; charset=UTF-8"
         pageEncoding="UTF-8" %>
<%@ page import="java.sql.*" %>

<%!
    private String escapeJson(String value) {
        if (value == null) {
            return "";
        }

        StringBuilder result = new StringBuilder();

        for (int i = 0; i < value.length(); i++) {
            char c = value.charAt(i);

            switch (c) {
                case '"':
                    result.append("\\\"");
                    break;
                case '\\':
                    result.append("\\\\");
                    break;
                case '\n':
                    result.append("\\n");
                    break;
                case '\r':
                    result.append("\\r");
                    break;
                case '\t':
                    result.append("\\t");
                    break;
                default:
                    if (c < 0x20) {
                        result.append(String.format("\\u%04x", (int)c));
                    } else {
                        result.append(c);
                    }
            }
        }

        return result.toString();
    }
%>

<%
    String url = "jdbc:mysql://localhost:3306/night_store";
    String user = "root";
    String password = "1234";

    String sql = "SELECT id, name, description, price, image, "
               + "stock, category, subcategory "
               + "FROM products ORDER BY id";

    StringBuilder json = new StringBuilder();

    try {
        Class.forName("com.mysql.cj.jdbc.Driver");

        try (
            Connection conn = DriverManager.getConnection(
                url, user, password
            );

            PreparedStatement pstmt = conn.prepareStatement(sql);

            ResultSet rs = pstmt.executeQuery()
        ) {
            json.append("[");

            boolean first = true;

            while (rs.next()) {

                if (!first) {
                    json.append(",");
                }

                first = false;

                json.append("{");

                json.append("\"id\":")
                    .append(rs.getInt("id")).append(",");

                json.append("\"name\":\"")
                    .append(escapeJson(rs.getString("name")))
                    .append("\",");

                json.append("\"description\":\"")
                    .append(escapeJson(rs.getString("description")))
                    .append("\",");

                json.append("\"price\":")
                    .append(rs.getInt("price")).append(",");

                json.append("\"image\":\"")
                    .append(escapeJson(rs.getString("image")))
                    .append("\",");

                json.append("\"stock\":")
                    .append(rs.getInt("stock")).append(",");

                json.append("\"category\":\"")
                    .append(escapeJson(rs.getString("category")))
                    .append("\",");

                json.append("\"subcategory\":\"")
                    .append(escapeJson(rs.getString("subcategory")))
                    .append("\"");

                json.append("}");
            }

            json.append("]");
        }

        out.print(json.toString());

    } catch (Exception e) {
        response.setStatus(500);
        out.print("{\"error\":\"商品資料讀取失敗\"}");
        application.log("Products API error", e);
    }
%>
