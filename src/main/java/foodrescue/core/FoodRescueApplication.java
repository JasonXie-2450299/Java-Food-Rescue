package foodrescue.core;

import foodrescue.booking.NoShowPolicy;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.context.annotation.Bean;
import org.springframework.security.crypto.password.Pbkdf2PasswordEncoder;
import org.springframework.security.crypto.password.PasswordEncoder;
import java.time.Duration;

@SpringBootApplication
public class FoodRescueApplication {
    public static void main(String[] args) {
        SpringApplication.run(FoodRescueApplication.class,args);
    }

    public record PolicySettings(int limit, int windowDays, int cooldownDays) {}

    @Bean
    PolicySettings policySettings(@Value("${foodrescue.no-show-limit}") int threshold,
                                  @Value("${foodrescue.window-days}") int windowDays,
                                  @Value("${foodrescue.cooldown-days}") int cooldownDays) {
        return new PolicySettings(threshold, windowDays, cooldownDays);
    }

    @Bean
    NoShowPolicy noShowPolicy(PolicySettings rules) {
        return new NoShowPolicy(rules.limit(), Duration.ofDays(rules.windowDays()), Duration.ofDays(rules.cooldownDays()));
    }

    @Bean
    PasswordEncoder passwords() {
        return Pbkdf2PasswordEncoder.defaultsForSpringSecurity_v5_8();
    }
}
