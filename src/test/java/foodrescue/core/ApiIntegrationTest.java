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
import java.util.Set;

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
    private static final int OPEN_BATCHES=12;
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
            if ("STUDENT".equals(state().at("/user/role").asText()) && state().at("/user/balanceCents").asInt()<5000)
                send("wallet/topup",Map.of("amountCents",5000),200);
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
        await().atMost(Duration.ofSeconds(12)).until(()->lin.state().get("notifications").size()==2);
        String event=jdbc.queryForObject("select id from booking_events where type='RESERVED'",Long.class).toString();
        outbox.consume(event);
        var page=lin.state();
        assertEquals(2,page.get("notifications").size());
        assertEquals(page.at("/bookings/0/id"),page.at("/notifications/0/bookingId"));
        assertEquals("RESERVED",page.at("/notifications/0/type").asText());
        for (JsonNode notice : new Browser().login("zhou").state().get("notifications")) assertEquals("TOPUP",notice.get("type").asText());
        lin.send("notifications/read",Map.of(),200);
        assertTrue(lin.state().at("/notifications/0/read").asBoolean());
    }

    @Test void noShowAcrossStoresAndRecovery() throws Exception {
        Browser chen=new Browser().login("chen");
        assertEquals(2,chen.state().at("/eligibility/countedNoShows").asInt());
        long id=chen.state().at("/batches/0/id").asLong();
        chen.send("batches/"+id+"/reserve",Map.of(),200);
        chen.send("demo/advance",Map.of("minutes",61),200);
        JsonNode page=chen.state();
        assertFalse(page.at("/eligibility/canBook").asBoolean());
        var triggers=page.at("/eligibility/roundBookingIds");
        assertEquals(3,triggers.size());
        for (int i=0;i<3;i++) assertEquals(page.at("/bookings/"+(2-i)+"/id"),triggers.get(i));
        assertEquals(0,page.at("/eligibility/countedNoShows").asInt());
        assertEquals("NO_SHOW_COOLDOWN",chen.send("batches/"+id+"/reserve",Map.of(),403).get("code").asText());
        chen.send("demo/advance",Map.of("minutes",10080),200);
        assertTrue(chen.state().at("/eligibility/canBook").asBoolean());
        assertEquals(0,chen.state().at("/eligibility/countedNoShows").asInt());
        assertTrue(chen.state().at("/eligibility/roundBookingIds").isEmpty());
        assertEquals(3,chen.state().get("bookings").size());
    }

    @Test void guestSeesOpenBatchesAndStudentsKeepOnlyTheirOwnHistory() throws Exception {
        Browser guest=new Browser(),lin=new Browser().login("lin"),chen=new Browser().login("chen");
        assertEquals(OPEN_BATCHES,guest.state().get("batches").size());
        assertEquals(OPEN_BATCHES,lin.state().get("batches").size());
        assertEquals(OPEN_BATCHES+2,chen.state().get("batches").size());
        long id=guest.state().at("/batches/0/id").asLong();
        lin.send("batches/"+id+"/reserve",Map.of(),200);
        lin.send("demo/advance",Map.of("minutes",31),200);
        assertEquals(OPEN_BATCHES-1,guest.state().get("batches").size());
        assertEquals(OPEN_BATCHES-1+2,chen.state().get("batches").size());
        JsonNode snapshot=lin.state();
        assertEquals(id,snapshot.at("/batches/0/id").asLong());
        assertEquals(8,snapshot.at("/bookings/0/pickupCode").asText().length());
        assertEquals(OPEN_BATCHES+5,new Browser().login("admin").state().get("batches").size());
    }

    @Test void upgradingTwoShopsOncePreservesExistingOrdersAndWallet() throws Exception {
        Browser student=new Browser().login("lin");
        var first=student.state().at("/batches/0");
        student.send("batches/"+first.get("id").asLong()+"/reserve",Map.of(),200);
        var before=student.state();

        // Recreate the two-store installation in this test's disposable H2 database.
        String extra="select store_id from accounts where username in ('demo.jiyi','demo.qiugu','demo.xiashu')";
        jdbc.update("delete from food_batches where store_id in ("+extra+")");
        jdbc.update("delete from stores where id in ("+extra+")");
        jdbc.update("delete from accounts where username in ('demo.jiyi','demo.qiugu','demo.xiashu')");
        jdbc.update("update stores set name='校园面包房',location='学苑路 · 一食堂东侧' where id=?",first.get("storeId").asLong());
        jdbc.update("update accounts set name='校园面包房' where username='bakery'");
        data.run(null);
        data.run(null);

        var after=student.state();
        assertEquals(OPEN_BATCHES,after.get("batches").size());
        assertEquals(5,jdbc.queryForObject("select count(*) from stores",Integer.class));
        assertEquals(first.get("storeId"),after.at("/batches/0/storeId"));
        assertEquals("春禾苑西点部",after.at("/batches/0/storeName").asText());
        assertEquals("春禾苑西点部",new Browser().login("bakery").state().at("/user/name").asText());
        assertEquals(before.get("bookings"),after.get("bookings"));
        assertEquals(before.get("wallet"),after.get("wallet"));
        assertEquals(before.at("/user/balanceCents"),after.at("/user/balanceCents"));
    }

    @Test void jiadingShopsHaveSeparateCatalogsAndMerchantAccounts() throws Exception {
        var shops=Map.of("bakery","春禾苑西点部","cafe","艺嘉楼咖啡厅",
                         "demo.jiyi","悦享济忆屋","demo.qiugu","秋谷苑","demo.xiashu","夏菽苑");
        var menu=new Browser().state().get("batches");
        assertEquals(OPEN_BATCHES,menu.size());
        assertEquals(shops.size(),Set.copyOf(menu.findValuesAsText("storeId")).size());
        assertEquals(Set.copyOf(shops.values()),Set.copyOf(menu.findValuesAsText("storeName")));
        var dashboard=new Browser().login("admin").state().at("/stats/stores");
        assertEquals(shops.size(),dashboard.size());
        assertEquals(Set.copyOf(shops.values()),Set.copyOf(dashboard.findValuesAsText("storeName")));
        for(var entry:shops.entrySet()){
            var page=new Browser().login(entry.getKey()).state();
            assertEquals("MERCHANT",page.at("/user/role").asText());
            assertEquals(entry.getValue(),page.at("/user/storeName").asText());
            var storeId=page.at("/user/storeId");
            var catalog=page.get("batches");
            for(JsonNode batch:catalog)assertEquals(storeId,batch.get("storeId"));
            var ids=Set.copyOf(catalog.findValuesAsText("id"));
            int listed=0;
            for(JsonNode batch:menu)if(storeId.equals(batch.get("storeId"))){
                listed++;
                assertEquals(entry.getValue(),batch.get("storeName").asText());
                assertTrue(batch.get("location").asText().contains("嘉定校区"));
                assertTrue(ids.contains(batch.get("id").asText()));
            }
            assertTrue(listed>=2,entry.getKey());
        }
    }

    @Test void rankIsPerBatchAndExcludesPromotedAndWithdrawnStudents() throws Exception {
        Browser lin=new Browser().login("lin"),zhou=new Browser().login("zhou"),chen=new Browser().login("chen");
        var batches=lin.state().get("batches");
        for(int i=0;i<2;i++) {
            long id=batches.get(i).get("id").asLong();
            jdbc.update("update food_batches set capacity=1 where id=?",id);
            lin.send("batches/"+id+"/reserve",Map.of(),200);
            zhou.send("batches/"+id+"/waitlist",Map.of(),200);
            chen.send("batches/"+id+"/waitlist",Map.of(),200);
        }
        checkRanks(chen.state(),2);
        lin.send("bookings/"+lin.state().at("/bookings/0/id").asLong()+"/cancel",Map.of(),200);
        zhou.send("bookings/"+zhou.state().at("/bookings/1/id").asLong()+"/cancel",Map.of(),200);
        checkRanks(chen.state(),1);
        assertTrue(zhou.state().at("/bookings/0/position").isNull());
    }

    @Test void shopSeesItsOwnSalesAndRefundsWithoutStudentDetails() throws Exception {
        Browser lin=new Browser().login("lin"),bakery=new Browser().login("bakery"),cafe=new Browser().login("cafe");
        long batchId=lin.state().at("/batches/0/id").asLong();
        lin.send("batches/"+batchId+"/reserve",Map.of(),200);
        JsonNode sales=bakery.state().get("sales");
        assertEquals("RESERVED",sales.at("/0/type").asText());
        assertEquals(690,sales.at("/0/cents").asInt());
        lin.send("bookings/"+lin.state().at("/bookings/0/id").asLong()+"/cancel",Map.of(),200);
        sales=bakery.state().get("sales");
        assertEquals(1,sales.size());
        assertEquals("REFUND",sales.at("/0/type").asText());
        assertTrue(cafe.state().get("sales").isEmpty());
        assertTrue(lin.state().get("sales").isEmpty());
    }

    private static void checkRanks(JsonNode page,int expected) {
        int waiting=0;
        for (JsonNode row:page.get("bookings")) {
            if ("WAITING".equals(row.get("status").asText())) {
                waiting++;
                assertEquals(expected,row.get("position").asInt());
            } else assertTrue(row.get("position").isNull());
        }
        assertEquals(2,waiting);
    }

    @Test void policyEdges() { NoShowPolicyTest.main(new String[0]); }

    @Test void readingASnapshotLeavesLaterAndOtherStudentsMessagesUnread() throws Exception {
        Browser lin=new Browser().login("lin"),zhou=new Browser().login("zhou");
        long batchId=lin.state().at("/batches/1/id").asLong();
        lin.send("batches/"+batchId+"/reserve",Map.of(),200);
        zhou.send("batches/"+batchId+"/reserve",Map.of(),200);
        outbox.relay();
        await().atMost(Duration.ofSeconds(12)).until(()->lin.state().get("notifications").size()==2
            && zhou.state().get("notifications").size()==2);
        long own=lin.state().at("/notifications/0/id").asLong();
        long other=zhou.state().at("/notifications/0/id").asLong();
        lin.send("bookings/"+lin.state().at("/bookings/0/id").asLong()+"/cancel",Map.of(),200);
        outbox.relay();
        await().atMost(Duration.ofSeconds(12)).until(()->lin.state().get("notifications").size()==4);
        lin.send("notifications/read",Map.of("ids",java.util.List.of(own,other)),200);
        JsonNode notices=lin.state().get("notifications");
        assertTrue(notices.at("/2/read").asBoolean());
        assertFalse(notices.at("/0/read").asBoolean());
        assertFalse(zhou.state().at("/notifications/0/read").asBoolean());
        lin.send("notifications/read",Map.of("ids",java.util.List.of(-1)),400);
    }
}
