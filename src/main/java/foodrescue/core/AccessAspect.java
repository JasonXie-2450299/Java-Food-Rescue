package foodrescue.core;

import jakarta.servlet.http.HttpServletRequest;
import org.aspectj.lang.ProceedingJoinPoint;
import org.aspectj.lang.annotation.Around;
import org.aspectj.lang.annotation.Aspect;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Component;
import java.util.Arrays;

@Aspect
@Component
public class AccessAspect {
    private final Logger log=LoggerFactory.getLogger(getClass());
    private final HttpServletRequest request;
    private final AccountRepository accounts;
    private final DemoData demo;

    public AccessAspect(HttpServletRequest request,AccountRepository accounts, DemoData demo) {
        this.request=request; this.accounts=accounts; this.demo=demo;
    }

    @Around("@annotation(role)")
    public Object verify(ProceedingJoinPoint action,RequireRole role) throws Throwable {
        long start=System.nanoTime();
        Long id=(Long)request.getSession().getAttribute("accountId");
        String result="failed";
        try {
            if (id == null) throw new RuleViolation(401,"LOGIN_REQUIRED","请先登录");
            Account actor=accounts.findById(id).orElseThrow(()->new RuleViolation(401,"SESSION_EXPIRED","请重新登录"));
            if ((actor.demoAccount && !demo.enabled()) || !Arrays.asList(role.value()).contains(actor.role))
                throw new RuleViolation(403,"FORBIDDEN","当前账号没有该操作权限");
            request.setAttribute("actor",actor);
            Object data=action.proceed();
            result="ok";
            return data;
        } finally {
            log.info("action={} account={} result={} elapsedMs={}",action.getSignature().getName(),
                id,result,(System.nanoTime()-start)/1_000_000);
        }
    }
}
