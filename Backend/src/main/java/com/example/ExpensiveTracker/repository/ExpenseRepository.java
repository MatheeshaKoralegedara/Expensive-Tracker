package com.example.ExpensiveTracker.repository;

import com.example.ExpensiveTracker.model.Expense;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.JpaSpecificationExecutor;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.Collection;
import java.util.List;
import java.util.Optional;

public interface ExpenseRepository extends JpaRepository<Expense, Long>, JpaSpecificationExecutor<Expense> {

    List<Expense> findByUserId(Long userId);
    List<Expense> findByUserIdAndCategory(Long userId, String category);
    List<Expense> findByUserIdAndDateBetween(Long userId, LocalDate startDate, LocalDate endDate);
    Optional<Expense> findByIdAndUserId(Long id, Long userId);
    List<Expense> findByIdInAndUserId(Collection<Long> ids, Long userId);
    List<Expense> findTop200ByUserIdOrderByDateDescIdDesc(Long userId);

    @Query("select coalesce(sum(e.amount), 0) from Expense e where e.user.id = :userId")
    BigDecimal sumByUserId(@Param("userId") Long userId);

    @Query("select coalesce(sum(e.amount), 0) from Expense e "
            + "where e.user.id = :userId and e.date between :start and :end")
    BigDecimal sumByUserIdAndDateBetween(@Param("userId") Long userId,
                                         @Param("start") LocalDate start,
                                         @Param("end") LocalDate end);

    @Query("select e.category, sum(e.amount) from Expense e where e.user.id = :userId group by e.category")
    List<Object[]> sumByCategory(@Param("userId") Long userId);

    long countByUserIdAndDateBetween(Long userId, LocalDate start, LocalDate end);
    List<Expense> findTop5ByUserIdAndDateBetweenOrderByDateDescIdDesc(Long userId, LocalDate start, LocalDate end);

    Optional<Expense> findFirstByUserIdAndDateBetweenOrderByAmountDescIdDesc(Long userId, LocalDate start, LocalDate end);

    @Query("select e.date, e.category, sum(e.amount) from Expense e "
            + "where e.user.id = :userId and e.date between :start and :end group by e.date, e.category")
    List<Object[]> sumByDayAndCategory(@Param("userId") Long userId,
                                       @Param("start") LocalDate start,
                                       @Param("end") LocalDate end);

    @Query("select e.date, sum(e.amount) from Expense e "
            + "where e.user.id = :userId and e.date between :start and :end group by e.date")
    List<Object[]> sumByDay(@Param("userId") Long userId,
                            @Param("start") LocalDate start,
                            @Param("end") LocalDate end);

    @Query("select e.category, sum(e.amount) from Expense e "
            + "where e.user.id = :userId and e.date between :start and :end group by e.category")
    List<Object[]> sumByCategoryBetween(@Param("userId") Long userId,
                                        @Param("start") LocalDate start,
                                        @Param("end") LocalDate end);
}
