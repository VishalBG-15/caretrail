package com.caretrail.repository;

import com.caretrail.entity.User;
import com.caretrail.entity.enums.Role;
import org.springframework.data.jpa.repository.JpaRepository;

import java.util.List;
import java.util.Optional;

public interface UserRepository extends JpaRepository<User, Long> {

    Optional<User> findByEmailIgnoreCase(String email);

    boolean existsByEmailIgnoreCase(String email);

    boolean existsByRole(Role role);

    long countByRoleAndActiveTrue(Role role);

    Optional<User> findFirstByRoleAndActiveTrueOrderByIdAsc(Role role);

    List<User> findByRoleAndActiveTrueOrderByFullNameAsc(Role role);

    List<User> findByRoleNotAndActiveTrueOrderByRoleAscFullNameAsc(Role role);

    List<User> findAllByOrderByRoleAscFullNameAsc();

    List<User> findByRoleAndSpecialtyIsNull(Role role);
}
