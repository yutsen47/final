
<%@ page import="java.sql.*" %>
<%@ page import="java.security.*" %>
<%@ page import="javax.crypto.*" %>
<%@ page import="javax.crypto.spec.*" %>
<%@ page import="java.util.Base64" %>
<%@ page import="java.nio.charset.StandardCharsets" %>
<%@ page import="java.util.*" %>

<%@ page contentType="application/json; charset=UTF-8" pageEncoding="UTF-8" %>

<%!

    private static final String DB_URL =
        "jdbc:mysql://localhost:3306/night_store?useUnicode=true&characterEncoding=UTF-8&serverTimezone=Asia/Taipei";

    private static final String DB_USER = "root";

    private static final String DB_PASSWORD = "1234";

    public String jsonEscape(String value) {
        if (value == null) return "";
        return value.replace("\\", "\\\\")
                    .replace("\"", "\\\"")
                    .replace("\n", "\\n")
                    .replace("\r", "\\r");
    }

    public String jsonResponse(boolean success, String message) {
        return "{\"success\":" + success +
               ",\"message\":\"" + jsonEscape(message) + "\"}";
    }

    public String hashPassword(String password) throws Exception {
        byte[] salt = new byte[16];
        SecureRandom random = new SecureRandom();
        random.nextBytes(salt);

        PBEKeySpec spec = new PBEKeySpec(
            password.toCharArray(), salt, 120000, 256
        );

        SecretKeyFactory factory =
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");

        byte[] hash = factory.generateSecret(spec).getEncoded();
        spec.clearPassword();

        return Base64.getEncoder().encodeToString(salt) + ":" +
               Base64.getEncoder().encodeToString(hash);
    }

    public boolean verifyPassword(String password, String savedHash)
        throws Exception {

        String[] parts = savedHash.split(":");

        if (parts.length != 2) return false;

        byte[] salt = Base64.getDecoder().decode(parts[0]);
        byte[] originalHash = Base64.getDecoder().decode(parts[1]);

        PBEKeySpec spec = new PBEKeySpec(
            password.toCharArray(), salt, 120000, 256
        );

        SecretKeyFactory factory =
            SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256");

        byte[] newHash = factory.generateSecret(spec).getEncoded();
        spec.clearPassword();

        return MessageDigest.isEqual(originalHash, newHash);
    }
%>

<%
    request.setCharacterEncoding("UTF-8");

    String action = request.getParameter("action");
    String username = request.getParameter("username");
    String password = request.getParameter("password");
    String email = request.getParameter("email");

    if (action == null) {
        out.print(jsonResponse(false, "缺少操作類型"));
        return;
    }

    try {
        Class.forName("com.mysql.cj.jdbc.Driver");

        try (Connection conn = DriverManager.getConnection(
                DB_URL, DB_USER, DB_PASSWORD)) {

            if ("register".equals(action)) {

                if (username == null || username.trim().isEmpty()
                    || password == null || password.isEmpty()) {

                    out.print(jsonResponse(false, "帳號與密碼必填"));
                    return;
                }

                username = username.trim();

                if (username.length() > 50) {
                    out.print(jsonResponse(false, "帳號長度不可超過50字"));
                    return;
                }

                if (password.length() < 8) {
                    out.print(jsonResponse(false, "密碼至少需要8個字元"));
                    return;
                }

                if (email != null && email.length() > 100) {
                    out.print(jsonResponse(false, "Email 長度不可超過100字"));
                    return;
                }

                String checkSql =
                    "SELECT id FROM users WHERE username = ?";

                try (PreparedStatement ps = conn.prepareStatement(checkSql)) {
                    ps.setString(1, username);

                    try (ResultSet rs = ps.executeQuery()) {
                        if (rs.next()) {
                            out.print(jsonResponse(false, "此帳號已存在"));
                            return;
                        }
                    }
                }

                String hashedPassword = hashPassword(password);

                String insertSql =
                    "INSERT INTO users (username, password, email) VALUES (?, ?, ?)";

                try (PreparedStatement ps = conn.prepareStatement(insertSql)) {
                    ps.setString(1, username);
                    ps.setString(2, hashedPassword);
                    ps.setString(3, email == null ? "" : email.trim());

                    ps.executeUpdate();
                }

                out.print(jsonResponse(true, "會員註冊成功"));
                return;
            }

            else if ("login".equals(action)) {

                if (username == null || password == null) {
                    out.print(jsonResponse(false, "請輸入帳號與密碼"));
                    return;
                }

                String sql =
                    "SELECT id, username, password, email, phone, address " +
                    "FROM users WHERE username = ?";

                try (PreparedStatement ps = conn.prepareStatement(sql)) {

                    ps.setString(1, username.trim());

                    try (ResultSet rs = ps.executeQuery()) {

                        if (!rs.next()) {
                            out.print(jsonResponse(false, "帳號或密碼錯誤"));
                            return;
                        }

                        String savedPassword = rs.getString("password");

                        if (!verifyPassword(password, savedPassword)) {
                            out.print(jsonResponse(false, "帳號或密碼錯誤"));
                            return;
                        }

                        int userId = rs.getInt("id");

                        // 防止 Session 固定攻擊
                        request.changeSessionId();

                        session.setAttribute("userId", userId);

                        String result =
                            "{\"success\":true," +
                            "\"message\":\"登入成功\"," +
                            "\"user\":{" +
                            "\"id\":" + userId + "," +
                            "\"username\":\"" + jsonEscape(rs.getString("username")) + "\"," +
                            "\"email\":\"" + jsonEscape(rs.getString("email")) + "\"," +
                            "\"phone\":\"" + jsonEscape(rs.getString("phone")) + "\"," +
                            "\"address\":\"" + jsonEscape(rs.getString("address")) + "\"" +
                            "}}";

                        out.print(result);
                        return;
                    }
                }
            }

            // ==========================
            // 檢查登入狀態
            // ==========================
            else if ("check".equals(action)) {

                Integer userId = (Integer) session.getAttribute("userId");

                if (userId == null) {
                    out.print(jsonResponse(false, "尚未登入"));
                    return;
                }

                String sql =
                    "SELECT id, username, email, phone, address " +
                    "FROM users WHERE id = ?";

                try (PreparedStatement ps = conn.prepareStatement(sql)) {

                    ps.setInt(1, userId);

                    try (ResultSet rs = ps.executeQuery()) {

                        if (!rs.next()) {
                            session.invalidate();
                            out.print(jsonResponse(false, "會員不存在"));
                            return;
                        }

                        String result =
                            "{\"success\":true," +
                            "\"message\":\"已登入\"," +
                            "\"user\":{" +
                            "\"id\":" + rs.getInt("id") + "," +
                            "\"username\":\"" + jsonEscape(rs.getString("username")) + "\"," +
                            "\"email\":\"" + jsonEscape(rs.getString("email")) + "\"," +
                            "\"phone\":\"" + jsonEscape(rs.getString("phone")) + "\"," +
                            "\"address\":\"" + jsonEscape(rs.getString("address")) + "\"" +
                            "}}";

                        out.print(result);
                        return;
                    }
                }
            }

            // ==========================
            // 會員登出
            // ==========================
            else if ("logout".equals(action)) {

                session.invalidate();

                out.print(jsonResponse(true, "已成功登出"));
                return;
            }

            else {
                out.print(jsonResponse(false, "不支援的操作"));
                return;
            }
        }

    } catch (Exception e) {
        application.log("user_api.jsp 發生錯誤", e);
        out.print(jsonResponse(false, "系統發生錯誤，請稍後再試"));
    }
%>
