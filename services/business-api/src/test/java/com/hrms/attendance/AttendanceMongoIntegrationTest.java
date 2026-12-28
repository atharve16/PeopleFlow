package com.hrms.attendance;

import com.hrms.attendance.model.AttendanceRecord;
import com.hrms.attendance.model.AttendanceSession;
import com.hrms.attendance.repository.AttendanceRepository;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.data.mongodb.core.MongoTemplate;
import org.springframework.test.context.DynamicPropertyRegistry;
import org.springframework.test.context.DynamicPropertySource;
import org.testcontainers.containers.MongoDBContainer;
import org.testcontainers.junit.jupiter.Container;
import org.testcontainers.junit.jupiter.Testcontainers;
import org.testcontainers.utility.DockerImageName;
import com.hrms.audit.service.AuditService;
import static org.assertj.core.api.Assertions.*;
import static org.mockito.Mockito.doNothing;
import static org.mockito.ArgumentMatchers.any;

@Testcontainers(disabledWithoutDocker = true)
@SpringBootTest(properties={"app.auth.jwt.secret=jwt-test-secret-at-least-thirty-two-characters","app.auth.otp.hash-secret=otp-test-secret-at-least-thirty-two-characters","app.auth.mail.from=noreply@example.com","spring.data.mongodb.auto-index-creation=true","management.health.mongo.enabled=false"})
class AttendanceMongoIntegrationTest {
 @Container static final MongoDBContainer MONGO=new MongoDBContainer(DockerImageName.parse("mongo:7.0.16"));
 @DynamicPropertySource static void mongo(DynamicPropertyRegistry r){r.add("spring.data.mongodb.uri",MONGO::getReplicaSetUrl);r.add("spring.data.mongodb.database",()->"hrms_attendance_test");}
 @Autowired AttendanceRepository records;@Autowired MongoTemplate template;@MockBean AuditService audit;
 @BeforeEach void clean(){records.deleteAll();doNothing().when(audit).record(any(),any(),any(),any(),any(),any(),any());}
 @Test void createsUniqueDailyAttendanceIndex(){
  var names=template.indexOps(AttendanceRecord.class).getIndexInfo().stream().map(i->i.getName()).toList();
  assertThat(names).contains("employee_work_date_unique","work_date_status","employee_work_date_query","punch_request_unique");
  var index=template.getCollection("attendance_records").listIndexes().into(new java.util.ArrayList<org.bson.Document>()).stream()
   .filter(i->"punch_request_unique".equals(i.getString("name"))).findFirst().orElseThrow();
  assertThat(index.getBoolean("unique")).isTrue();
  assertThat(index.get("key",org.bson.Document.class).getInteger("sessions.punchRequestIds")).isEqualTo(1);
  assertThat(index.get("partialFilterExpression",org.bson.Document.class)
   .get("sessions.punchRequestIds",org.bson.Document.class).getString("$type")).isEqualTo("string");
 }
 @Test void duplicateEmployeeAndWorkDateIsRejected(){AttendanceRecord one=new AttendanceRecord();one.setId("507f1f77bcf86cd799439011");one.setEmployeeId("e");one.setWorkDate(java.time.LocalDate.of(2026,11,1));records.save(one);AttendanceRecord two=new AttendanceRecord();two.setId("507f1f77bcf86cd799439012");two.setEmployeeId("e");two.setWorkDate(java.time.LocalDate.of(2026,11,1));assertThatThrownBy(()->records.save(two)).isInstanceOf(DuplicateKeyException.class);}
 @Test void requestKeyCannotBeReusedAcrossDatesOrActions(){
  AttendanceRecord first=new AttendanceRecord();first.setId("507f1f77bcf86cd799439011");first.setEmployeeId("e");first.setWorkDate(java.time.LocalDate.of(2026,11,1));
  AttendanceSession checkIn=new AttendanceSession();checkIn.setCheckInRequestId("request-key-123456");checkIn.getPunchRequestIds().add("request-key-123456");first.setSessions(java.util.List.of(checkIn));records.save(first);
  AttendanceRecord second=new AttendanceRecord();second.setId("507f1f77bcf86cd799439012");second.setEmployeeId("another-employee");second.setWorkDate(java.time.LocalDate.of(2026,11,2));
  AttendanceSession checkOut=new AttendanceSession();checkOut.setCheckOutRequestId("request-key-123456");checkOut.getPunchRequestIds().add("request-key-123456");second.setSessions(java.util.List.of(checkOut));
  assertThatThrownBy(()->records.save(second)).isInstanceOf(DuplicateKeyException.class);
 }
 @Test void simultaneousSavesOfOneVersionCannotBothCommit() throws Exception {
  AttendanceRecord seed=new AttendanceRecord();seed.setId("507f1f77bcf86cd799439021");seed.setEmployeeId("same-employee");seed.setWorkDate(java.time.LocalDate.of(2026,11,3));records.save(seed);
  AttendanceRecord first=records.findById(seed.getId()).orElseThrow();
  AttendanceRecord second=records.findById(seed.getId()).orElseThrow();
  AttendanceSession firstSession=new AttendanceSession();firstSession.setSessionId("first");first.getSessions().add(firstSession);
  AttendanceSession secondSession=new AttendanceSession();secondSession.setSessionId("second");second.getSessions().add(secondSession);
  var executor=java.util.concurrent.Executors.newFixedThreadPool(2);
  var start=new java.util.concurrent.CountDownLatch(1);
  try {
   var a=executor.submit(()->{start.await();try{records.save(first);return true;}catch(org.springframework.dao.OptimisticLockingFailureException ex){return false;}});
   var b=executor.submit(()->{start.await();try{records.save(second);return true;}catch(org.springframework.dao.OptimisticLockingFailureException ex){return false;}});
   start.countDown();
   assertThat((a.get()?1:0)+(b.get()?1:0)).isEqualTo(1);
   assertThat(records.findById(seed.getId()).orElseThrow().getSessions()).hasSize(1);
  } finally {executor.shutdownNow();}
 }
 @Test void simultaneousFirstCheckInsCannotCreateTwoDailyRecords() throws Exception {
  AttendanceRecord first=new AttendanceRecord();first.setId("507f1f77bcf86cd799439031");first.setEmployeeId("same-employee");first.setWorkDate(java.time.LocalDate.of(2026,11,4));
  AttendanceSession firstSession=new AttendanceSession();firstSession.setSessionId("first");firstSession.getPunchRequestIds().add("first-request-123456");first.setSessions(java.util.List.of(firstSession));
  AttendanceRecord second=new AttendanceRecord();second.setId("507f1f77bcf86cd799439032");second.setEmployeeId("same-employee");second.setWorkDate(java.time.LocalDate.of(2026,11,4));
  AttendanceSession secondSession=new AttendanceSession();secondSession.setSessionId("second");secondSession.getPunchRequestIds().add("second-request-123456");second.setSessions(java.util.List.of(secondSession));
  var executor=java.util.concurrent.Executors.newFixedThreadPool(2);
  var start=new java.util.concurrent.CountDownLatch(1);
  try {
   var a=executor.submit(()->{start.await();try{records.save(first);return true;}catch(DuplicateKeyException ex){return false;}});
   var b=executor.submit(()->{start.await();try{records.save(second);return true;}catch(DuplicateKeyException ex){return false;}});
   start.countDown();
   assertThat((a.get()?1:0)+(b.get()?1:0)).isEqualTo(1);
   assertThat(records.findByEmployeeIdAndWorkDate("same-employee",java.time.LocalDate.of(2026,11,4)).orElseThrow().getSessions()).hasSize(1);
  } finally {executor.shutdownNow();}
 }
 @Test void multikeyIndexAloneDoesNotRejectDuplicateKeysWithinOneDocument() {
  AttendanceRecord record=new AttendanceRecord();record.setId("507f1f77bcf86cd799439041");record.setEmployeeId("same-employee");record.setWorkDate(java.time.LocalDate.of(2026,11,5));
  AttendanceSession first=new AttendanceSession();first.getPunchRequestIds().add("shared-request-123456");
  AttendanceSession second=new AttendanceSession();second.getPunchRequestIds().add("shared-request-123456");
  record.setSessions(java.util.List.of(first,second));
  assertThat(records.save(record).getSessions()).hasSize(2);
 }
}
