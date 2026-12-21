package foodrescue.core;

import org.springframework.data.jpa.repository.JpaRepository;
import java.util.List;

public interface BatchRepository extends JpaRepository<Batch, Long> {
    List<Batch> findAllByOrderByIdAsc();
    List<Batch> findByStoreIdOrderByIdAsc(Long storeId);
}
