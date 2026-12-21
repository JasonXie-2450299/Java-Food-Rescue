package foodrescue.core;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import foodrescue.booking.NoShowPolicyTest;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.mock.web.MockHttpSession;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Duration;
import java.util.Map;

import static org.awaitility.Awaitility.await;
import static org.junit.jupiter.api.Assertions.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@SpringBootTest(properties={
    "spring.datasource.url=jdbc:h2:mem:api;DB_CLOSE_DELAY=-1;LOCK_TIMEOUT=20000",
    "foodrescue.jobs=false", "foodrescue.demo=true","spring.artemis.embedded.server-id=55"
})
@AutoConfigureMockMvc
class ApiIntegrationTest {
    @Autowired MockMvc http;
    @Autowired ObjectMapper json;
    @Autowired Outbox outbox;
    @Autowired DemoData data;
    @Autowired JdbcTemplate jdbc;

    @BeforeEach void prepare() { data.reset(); }

    private class Browser {
        final MockHttpSession session=new MockHttpSession();
        JsonNode state() throws Exception {
            return json.readTree(http.perform(get("/api/state").session(session))
                .andExpect(status().isOk()).andReturn().getResponse().getContentAsByteArray());
        }
        JsonNode send(String path,Object body,int expected) throws Exception {
            String token=state().get("csrfToken").asText();
            return json.readTree(http.perform(post("/api/"+path).session(session)
                .header("X-CSRF-Token",token).contentType("application/json")
                .content(json.writeValueAsBytes(body))).andExpect(status().is(expected))
                .andReturn().getResponse().getContentAsByteArray());
        }
        Browser login(String name) throws Exception {
            send("login",Map.of("username",name,"password","Rescue123"),200);
            return this;
        }
    }

    @Test void sessionAndRoles() throws Exception {
        Browser b=new Browser();
        assertTrue(b.state().get("user").isNull());
        http.perform(post("/api/logout").session(b.session)).andExpect(status().isForbidden());
        b.send("register",Map.of("username","fresh_42","password","new-user-42","name","测试同学","role","ADMIN"),200);
        assertEquals("STUDENT",b.state().at("/user/role").asText());
        b.send("demo/advance",Map.of("minutes",3),403);
        b.send("pickups/redeem",Map.of("pickupCode","12345678"),403);
        b.send("demo/reset",Map.of(),403);
        assertTrue(b.state().get("events").isEmpty());
        assertFalse(b.state().toString().contains("passwordHash"));
    }

    @Test void traderPublicationAndOwnership() throws Exception {
        Browser a=new Browser().login("bakery");
        var now=java.time.Instant.parse(a.state().get("now").asText());
        var form=new BatchForm("当日果盒","fruit","苹果","请向本店咨询",500,1200,1,
            now.plusSeconds(300),now.plusSeconds(600),now.plusSeconds(1200));
        long id=a.send("batches",form,200).get("id").asLong();
        new Browser().login("lin").send("batches",form,403);
        a.send("batches",Map.of("capacity",-1),400);
        Browser student=new Browser().login("zhou");
        student.send("batches/"+id+"/reserve",Map.of(),200);
        JsonNode row=student.state().at("/bookings/0");
        assertEquals(8,row.get("pickupCode").asText().length());
        new Browser().login("lin").send("bookings/"+row.get("id").asLong()+"/cancel",Map.of(),403);
        assertFalse(a.state().toString().contains(row.get("pickupCode").asText()));
        assertEquals("RESERVED",student.state().at("/bookings/0/status").asText());
    }

    @Test void jmsNotificationDeliveredAndDeduplicated() throws Exception {
        Browser lin=new Browser().login("lin");
        long id=lin.state().at("/batches/0/id").asLong();
        lin.send("batches/"+id+"/reserve",Map.of(),200);
        assertTrue(lin.state().get("notifications").isEmpty());
        outbox.relay();
        await().atMost(Duration.ofSeconds(12)).until(()->lin.state().get("notifications").size()==1);
        String event=jdbc.queryForObject("select id from booking_events",Long.class).toString();
        outbox.consume(event);
        assertEquals(1,lin.state().get("notifications").size());
        lin.send("notifications/read",Map.of(),200);
        assertTrue(lin.state().at("/notifications/0/read").asBoolean());
    }

    @Test void noShowAcrossStoresAndRecovery() throws Exception {
        Browser chen=new Browser().login("chen");
        assertEquals(2,chen.state().at("/eligibility/countedNoShows").asInt());
        long id=chen.state().at("/batches/0/id").asLong();
        chen.send("batches/"+id+"/reserve",Map.of(),200);
        chen.send("demo/advance",Map.of("minutes",61),200);
        assertFalse(chen.state().at("/eligibility/canBook").asBoolean());
        assertEquals("NO_SHOW_COOLDOWN",chen.send("batches/"+id+"/reserve",Map.of(),403).get("code").asText());
        chen.send("demo/advance",Map.of("minutes",10080),200);
        assertTrue(chen.state().at("/eligibility/canBook").asBoolean());
        assertEquals(0,chen.state().at("/eligibility/countedNoShows").asInt());
    }

    @Test void policyEdges() { NoShowPolicyTest.main(new String[0]); }
}
