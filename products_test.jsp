
<%@ page contentType="text/html; charset=UTF-8"
         pageEncoding="UTF-8" %>
<%@ page import="java.sql.*" %>

<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>午夜書屋－商品資料測試</title>
    <style>
        body {
            font-family: Arial, sans-serif;
            padding: 30px;
        }

        table {
            width: 100%;
            border-collapse: collapse;
        }

        th, td {
            border: 1px solid #ccc;
            padding: 10px;
            text-align: left;
        }

        th {
            background-color: #333;
            color: white;
        }
    </style>
</head>
<body>

    <h1>午夜書屋－商品資料</h1>

    <%
        String url = "jdbc:mysql://localhost:3306/night_store";
        String user = "root";
        String password = "1234";

        String sql = "SELECT id, name, price, stock, category, subcategory "
                   + "FROM products ORDER BY id";

        try {
            Class.forName("com.mysql.cj.jdbc.Driver");

            try (
                Connection conn = DriverManager.getConnection(
                    url, user, password
                );

                PreparedStatement pstmt = conn.prepareStatement(sql);

                ResultSet rs = pstmt.executeQuery()
            ) {
                int count = 0;
    %>

    <table>
        <tr>
            <th>商品編號</th>
            <th>商品名稱</th>
            <th>價格</th>
            <th>庫存</th>
            <th>大分類</th>
            <th>小分類</th>
        </tr>

        <%
            while (rs.next()) {
                count++;
        %>

        <tr>
            <td><%= rs.getInt("id") %></td>
            <td><%= rs.getString("name") %></td>
            <td>NT$ <%= rs.getInt("price") %></td>
            <td><%= rs.getInt("stock") %></td>
            <td><%= rs.getString("category") %></td>
            <td><%= rs.getString("subcategory") %></td>
        </tr>

        <%
            }
        %>
    </table>

    <h3>目前共有 <%= count %> 件商品</h3>

    <%
            }
        } catch (Exception e) {
            out.println("<h2>讀取商品失敗</h2>");
            out.println("<p>" + e.getMessage() + "</p>");
        }
    %>

</body>
</html>
