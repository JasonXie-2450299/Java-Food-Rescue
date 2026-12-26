package foodrescue.core;

import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpSession;
import jakarta.validation.Valid;
import jakarta.validation.constraints.*;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.web.bind.annotation.*;
import java.util.Locale;
import java.util.List;
import java.util.Map;
import java.time.Clock;

@RestController
@RequestMapping("/api")
public class ApiController {
    public record Credentials(@NotBlank @Size(max=24) String username, @NotBlank @Size(max=64) String password) {}
    public record Registration(@NotBlank @Pattern(regexp="[A-Za-z0-9_]{3,24}") String username,
        @NotBlank @Size(min=8,max=64) String password, @NotBlank @Size(max=24) String name) {}
    public record Ticket(@NotBlank String pickupCode) {}
    public record Jump(int minutes) {}
    public record TopUp(int amountCents) {}
    public record Selection(@NotEmpty @Size(max=200) List<@NotNull @Positive Long> ids) {}
    public record ReadNotices(@Size(max=60) List<@NotNull @Positive Long> ids) {}

    private final AccountRepository accounts;
    private final BatchRepository batches;
    private final BookingEngine engine;
    private final Dashboard dashboard;
    private final PasswordEncoder passwords;
    private final DemoData demo;
    private final Clock clock;
    private final HttpServletRequest request;
    private static final Map<String,Boolean> OK=Map.of("ok",true);

    public ApiController(AccountRepository accounts,BatchRepository batches, BookingEngine engine,
                          Dashboard dashboard, PasswordEncoder passwords,DemoData demo,Clock clock,
                          HttpServletRequest request) {
        this.accounts=accounts; this.batches=batches; this.engine=engine; this.dashboard=dashboard;
        this.passwords=passwords; this.demo=demo; this.clock=clock; this.request=request;
    }
    private Account actor() { return (Account)request.getAttribute("actor"); }

    @GetMapping("/state")
    public Dashboard.Page state(HttpSession session) {
        return dashboard.load((Long)session.getAttribute("accountId"),SessionGuard.token(session));
    }

    @PostMapping("/login")
    public Map<String,Boolean> login(@Valid @RequestBody Credentials input) {
        Account account=accounts.findByUsername(input.username().strip().toLowerCase(Locale.ROOT)).orElse(null);
        if (account==null || (account.demoAccount && !demo.enabled()) ||
                !passwords.matches(input.password(),account.passwordHash))
            throw new RuleViolation(401,"BAD_LOGIN","用户名或密码有误");
        return signIn(account);
    }

    private Map<String,Boolean> signIn(Account account) {
        HttpSession session=request.getSession();
        request.changeSessionId();
        session.removeAttribute("csrf");
        session.setAttribute("accountId",account.id);
        return OK;
    }

    @PostMapping("/register")
    public Map<String,Boolean> register(@Valid @RequestBody Registration input) {
        String username=input.username().toLowerCase(Locale.ROOT);
        if (accounts.findByUsername(username).isPresent())
            throw new RuleViolation(409,"USERNAME_TAKEN","该用户名已存在");
        Account account=new Account();
        account.username=username;
        account.passwordHash=passwords.encode(input.password());
        account.name=input.name().strip();
        account.role="STUDENT";
        return signIn(accounts.save(account));
    }

    @PostMapping("/logout")
    public Map<String,Boolean> logout(HttpSession session) {
        session.invalidate();
        return OK;
    }

    @RequireRole("MERCHANT")
    @PostMapping("/batches")
    public Map<String,Long> publish(@Valid @RequestBody BatchForm form) {
        return Map.of("id",batches.save(form.toEntity(actor().storeId,clock.instant())).id);
    }

    @RequireRole("MERCHANT")
    @PostMapping("/batches/{id}/withdraw")
    public Map<String,Boolean> withdraw(@PathVariable long id) {
        engine.withdraw(actor().id,id);
        return OK;
    }

    @RequireRole("MERCHANT")
    @PostMapping("/batches/{id}/delete")
    public Map<String,Boolean> delete(@PathVariable long id) {
        engine.hide(actor().id,id);
        return OK;
    }

    @RequireRole("MERCHANT")
    @PostMapping("/batches/delete")
    public Map<String,Boolean> deleteMany(@Valid @RequestBody Selection body) {
        engine.hideAll(actor().id,body.ids());
        return OK;
    }

    @RequireRole("MERCHANT")
    @PostMapping("/batches/{id}/edit")
    public Map<String,Boolean> edit(@PathVariable long id, @Valid @RequestBody BatchForm form) {
        engine.edit(actor().id,id,form);
        return OK;
    }

    @RequireRole("MERCHANT")
    @PostMapping("/batches/{id}/relist")
    public Map<String,Long> relist(@PathVariable long id, @Valid @RequestBody BatchForm form) {
        return Map.of("id",engine.relist(actor().id,id,form));
    }

    @RequireRole("STUDENT")
    @PostMapping("/batches/{id}/reserve")
    public Map<String,Boolean> reserve(@PathVariable long id) {
        engine.reserve(actor().id,id);
        return OK;
    }

    @RequireRole("STUDENT")
    @PostMapping("/batches/{id}/waitlist")
    public Map<String,Boolean> waitlist(@PathVariable long id) {
        engine.waitlist(actor().id,id);
        return OK;
    }

    @RequireRole("STUDENT")
    @PostMapping("/bookings/{id}/cancel")
    public Map<String,Boolean> cancel(@PathVariable long id) {
        engine.cancel(actor().id,id);
        return OK;
    }

    @RequireRole("STUDENT")
    @PostMapping("/bookings/{id}/confirm")
    public Map<String,Boolean> confirm(@PathVariable long id) {
        engine.confirm(actor().id,id);
        return OK;
    }

    @RequireRole("STUDENT")
    @PostMapping("/wallet/topup")
    public Map<String,Boolean> topUp(@RequestBody TopUp body) {
        if (!demo.enabled()) throw new RuleViolation(403,"DEMO_ONLY","模拟充值仅在演示环境可用");
        engine.topUp(actor().id,body.amountCents());
        return OK;
    }

    @RequireRole("MERCHANT")
    @PostMapping("/pickups/redeem")
    public BookingEngine.Receipt redeem(@Valid @RequestBody Ticket ticket) {
        return engine.redeem(actor().id,ticket.pickupCode());
    }

    @RequireRole("STUDENT")
    @PostMapping("/notifications/read")
    public Map<String,Boolean> read(@Valid @RequestBody(required=false) ReadNotices body) {
        dashboard.markRead(actor().id,body==null?null:body.ids());
        return OK;
    }

    @RequireRole({"STUDENT","MERCHANT","ADMIN"})
    @PostMapping("/demo/advance")
    public Map<String,Boolean> advance(@RequestBody Jump jump) {
        if (!actor().demoAccount) throw new RuleViolation(403,"DEMO_ONLY","仅限演示账号");
        demo.advance(jump.minutes());
        return OK;
    }

    @RequireRole("ADMIN")
    @PostMapping("/demo/reset")
    public Map<String,Boolean> reset() {
        if (!actor().demoAccount) throw new RuleViolation(403,"DEMO_ONLY","仅限演示管理员");
        demo.reset();
        return OK;
    }
}
