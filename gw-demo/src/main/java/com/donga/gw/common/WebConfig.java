package com.donga.gw.common;

import com.donga.gw.common.auth.MenuAuthInterceptor;
import org.springframework.context.annotation.Configuration;
import org.springframework.core.io.ClassPathResource;
import org.springframework.core.io.Resource;
import org.springframework.web.servlet.config.annotation.InterceptorRegistry;
import org.springframework.web.servlet.config.annotation.ResourceHandlerRegistry;
import org.springframework.web.servlet.config.annotation.WebMvcConfigurer;
import org.springframework.web.servlet.resource.PathResourceResolver;

import java.io.IOException;

/**
 * 웹 설정.
 *  - 권한 검사기를 모든 요청 앞에 건다
 *  - 화면은 React 가 만든 한 벌(index.html)이다. /board 같은 주소로 바로 들어와도
 *    서버가 index.html 을 돌려주고 라우팅은 브라우저가 한다.
 */
@Configuration
public class WebConfig implements WebMvcConfigurer {

    private final MenuAuthInterceptor menuAuth;

    public WebConfig(MenuAuthInterceptor menuAuth) {
        this.menuAuth = menuAuth;
    }

    @Override
    public void addInterceptors(InterceptorRegistry registry) {
        registry.addInterceptor(menuAuth).addPathPatterns("/**");
    }

    @Override
    public void addResourceHandlers(ResourceHandlerRegistry registry) {
        registry.addResourceHandler("/**")
                .addResourceLocations("classpath:/static/")
                .resourceChain(true)
                .addResolver(new PathResourceResolver() {
                    @Override
                    protected Resource getResource(String path, Resource location) throws IOException {
                        Resource found = location.createRelative(path);
                        if (found.exists() && found.isReadable()) {
                            return found;
                        }
                        if (path.startsWith("api/") || path.startsWith("wopi/")) {
                            return null;
                        }
                        return new ClassPathResource("/static/index.html");
                    }
                });
    }
}
