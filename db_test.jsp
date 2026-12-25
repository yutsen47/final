
<%@ page contentType="text/html; charset=UTF-8"
         pageEncoding="UTF-8" %>
<%@ page import="java.sql.*" %>

<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>MySQL 連線測試</title>
</head>
<body>

    <h1>午夜書屋－資料庫連線測試</h1>

    <%
        String url = "jdbc:mysql://localhost:3306/night_store";
        String user = "root";
        String password = "1234";

        try {
            Class.forName("com.mysql.cj.jdbc.Driver");

            Connection conn = DriverManager.getConnection(
                url, user, password
            );

            out.println("<h2>MySQL 連線成功！</h2>");

            conn.close();

        } catch (Exception e) {
            out.println("<h2>MySQL 連線失敗</h2>");
            out.println("<p>" + e.getMessage() + "</p>");
        }
    %>

</body>
</html>
