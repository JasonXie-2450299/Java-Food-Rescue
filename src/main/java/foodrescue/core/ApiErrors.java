package foodrescue.core;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.http.ResponseEntity;
import org.springframework.http.converter.HttpMessageNotReadableException;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.bind.MethodArgumentNotValidException;
import org.springframework.web.method.annotation.MethodArgumentTypeMismatchException;
import org.springframework.dao.DataIntegrityViolationException;
import java.time.Instant;

@RestControllerAdvice(assignableTypes=ApiController.class)
public class ApiErrors {
    private static final Logger LOG=LoggerFactory.getLogger(ApiErrors.class);
    record Error(String code,String message,Instant resumeAt) {}
    @ExceptionHandler(RuleViolation.class)
    ResponseEntity<Error> rule(RuleViolation ex) {
        return ResponseEntity.status(ex.httpStatus).body(new Error(ex.code,ex.getMessage(),ex.resumeAt));
    }
    @ExceptionHandler({MethodArgumentNotValidException.class, HttpMessageNotReadableException.class,
                       MethodArgumentTypeMismatchException.class})
    ResponseEntity<Error> invalid(Exception ex) {
        return ResponseEntity.badRequest().body(new Error("INVALID_INPUT","请检查必填项、长度、时间和数字格式",null));
    }
    @ExceptionHandler(DataIntegrityViolationException.class)
    ResponseEntity<Error> conflict(DataIntegrityViolationException ex) {
        return ResponseEntity.status(409).body(new Error("DUPLICATE","记录已存在，请刷新后确认",null));
    }
    @ExceptionHandler(Exception.class)
    ResponseEntity<Error> unavailable(Exception ex) {
        LOG.error("Unexpected API error",ex);
        return ResponseEntity.internalServerError().body(new Error("SERVER_ERROR","服务未能完成操作，请刷新重试",null));
    }
}
