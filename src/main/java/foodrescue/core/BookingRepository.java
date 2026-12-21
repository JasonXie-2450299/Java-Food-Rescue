package foodrescue.core;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BookingRepository extends JpaRepository<Booking, Long> {
    List<Booking> findByStudentIdOrderByIdDesc(Long studentId);
    List<Booking> findByStudentIdAndStatus(Long studentId, String status);
}
