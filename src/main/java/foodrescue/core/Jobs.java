package foodrescue.core;

import org.springframework.boot.autoconfigure.condition.ConditionalOnProperty;
import org.springframework.boot.context.event.ApplicationReadyEvent;
import org.springframework.context.event.EventListener;
import org.springframework.scheduling.annotation.Scheduled;
import org.springframework.stereotype.Component;

@Component
@org.springframework.scheduling.annotation.EnableScheduling
@ConditionalOnProperty(name="foodrescue.jobs",matchIfMissing=true)
public class Jobs {
    private final BookingEngine engine;
    private final DemoData demo;
    private volatile boolean ready;

    public Jobs(BookingEngine engine, DemoData demo) {
        this.engine=engine;
        this.demo=demo;
    }
    @EventListener(ApplicationReadyEvent.class)
    public void ready() { ready=true; }

    @Scheduled(fixedDelay=5000)
    public void expire() { if(ready) engine.sweep(); }

    @Scheduled(fixedDelay=60000)
    public void refresh() { if(ready && demo.enabled()) demo.refreshIfSoldOutOfTime(); }
}
