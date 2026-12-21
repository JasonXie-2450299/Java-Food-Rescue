package foodrescue.core;

import jakarta.servlet.FilterChain;
import jakarta.servlet.ServletException;
import jakarta.servlet.http.*;
import org.springframework.stereotype.Component;
import org.springframework.web.filter.OncePerRequestFilter;
import java.util.UUID;
import java.io.IOException;

@Component
public class SessionGuard extends OncePerRequestFilter {
    static String token(HttpSession session) {
        synchronized (session) {
            String token=(String)session.getAttribute("csrf");
            if(token==null){
                token=UUID.randomUUID().toString();
                session.setAttribute("csrf",token);
            }
            return token;
        }
    }

    @Override protected void doFilterInternal(HttpServletRequest req, HttpServletResponse res,
                                              FilterChain chain) throws IOException,ServletException {
        res.setHeader("X-Content-Type-Options","nosniff");
        res.setHeader("X-Frame-Options","DENY");
        res.setHeader("Referrer-Policy","same-origin");
        res.setHeader("Content-Security-Policy","default-src 'self'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; object-src 'none'; base-uri 'self'; frame-ancestors 'none'");
        // Protect writes even when a servlet mapping supplies an empty servlet path.
        if ("POST".equals(req.getMethod()) || req.getRequestURI().startsWith(req.getContextPath()+"/api/")) {
            res.setHeader("Cache-Control","no-store");
            if ("POST".equals(req.getMethod()) && !token(req.getSession()).equals(req.getHeader("X-CSRF-Token"))) {
                res.setStatus(403);
                res.setContentType("application/json;charset=UTF-8");
                res.getWriter().write("{\"code\":\"CSRF\",\"message\":\"会话已刷新，请重新加载页面\"}");
                return;
            }
        }
        chain.doFilter(req,res);
    }
}
