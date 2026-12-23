package com.donga.gw.common;

import org.springframework.boot.autoconfigure.flyway.FlywayMigrationStrategy;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/**
 * 마이그레이션 파일이 바뀌어도 서버가 뜨게 한다.
 *
 * <p>Flyway 는 이미 적용한 파일의 내용이 바뀌면 기동을 막는다. 운영 DB 라면 맞는 동작이지만,
 * 이 데모는 공개 저장소에 올리며 직원 정보를 가짜로 바꾸는 식으로 지난 파일을 손볼 일이 있다.
 * 그때마다 서버가 안 뜨면 곤란하므로, 뜨기 전에 기록된 검사값을 파일에 맞춰 고치고(repair) 진행한다.
 * 아직 적용하지 않은 파일은 평소대로 순서대로 적용된다.
 */
@Configuration
public class FlywayRepairConfig {

    @Bean
    FlywayMigrationStrategy repairThenMigrate() {
        return flyway -> {
            flyway.repair();
            flyway.migrate();
        };
    }
}
