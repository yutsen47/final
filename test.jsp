<%@ page contentType="text/html; charset=UTF-8"
         pageEncoding="UTF-8" %>

<!DOCTYPE html>
<html>
<head>
    <meta charset="UTF-8">
    <title>JSP 測試</title>
</head>
<body>

    <h1>JSP 執行成功！</h1>
    <p>歡迎來到午夜書屋後端系統。</p>

    <%
        out.println("<p>Java 版本：" +
            System.getProperty("java.version") + "</p>");
    %>

</body>
</html>