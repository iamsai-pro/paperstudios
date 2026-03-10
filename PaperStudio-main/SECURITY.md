# Security Policy

## Overview

PaperStudio implements multiple layers of security to protect user data, prevent abuse, and maintain academic integrity.

## Threat Model

### Primary Threats

1. **API Key Exposure**: Gemini API keys must never reach client code
2. **LaTeX Injection**: Malicious LaTeX commands executing arbitrary code
3. **Resource Exhaustion**: Compile bombs or infinite loops
4. **Data Leakage**: Unauthorized access to other users' projects
5. **AI Abuse**: Excessive generation requests or cost attacks

## Security Measures

### 1. API Key Protection

**Implementation**:
- Gemini API key stored as environment variable on backend only
- All AI calls proxied through backend endpoints
- No API keys in frontend code, Git history, or logs

**Verification**:
```bash
# Never do this
grep -r "GEMINI_API_KEY" frontend/

# Keys should only exist in
backend/.env (not committed)
```

### 2. LaTeX Sandboxing

**Container Security**:
- Compile workers run in isolated Docker containers
- Non-root user (UID 1000) for compilation
- Read-only filesystem except working directory
- Dropped Linux capabilities (no CAP_SYS_ADMIN, etc.)
- No network access
- CPU and memory limits enforced
- Hard timeout (30 seconds default)

**LaTeX Security Flags**:
```bash
pdflatex -no-shell-escape -interaction=nonstopmode main.tex
```

**Dangerous Commands Blocked**:
- `\write18` (shell execution)
- `\input{|}` (pipe commands)
- `\openout` (arbitrary file writes)
- `\immediate\write`
- `\special` (DVI specials)

**Docker Configuration**:
```dockerfile
# Security hardened
RUN useradd -m -u 1000 compiler
USER compiler
WORKDIR /work

# Resource limits in docker-compose
deploy:
  resources:
    limits:
      cpus: '2'
      memory: 2G
```

### 3. Input Validation

**File Uploads**:
- Max file size: 10MB
- Allowed types: PDF, TXT only
- MIME type verification
- Content sanitization

**LaTeX Content**:
```typescript
export function sanitizeLatexInput(content: string): string {
  const dangerous = [
    '\\write18',
    '\\input{|',
    '\\openout',
    '\\immediate',
    '\\special',
  ]
  
  let sanitized = content
  dangerous.forEach(cmd => {
    sanitized = sanitized.replace(new RegExp(cmd, 'gi'), '% REMOVED: ' + cmd)
  })
  
  return sanitized
}
```

### 4. Rate Limiting

**Endpoint Limits**:
- Global: 100 requests per 15 minutes per IP
- Generation: 10 requests per hour per user
- Compilation: 20 requests per hour per project
- AI Detection: 50 requests per hour per IP

**Implementation**:
```typescript
await fastify.register(rateLimit, {
  max: 100,
  timeWindow: '15 minutes'
})

// Per-route limits
fastify.post('/api/generate-ieee', {
  config: {
    rateLimit: {
      max: 10,
      timeWindow: '1 hour'
    }
  }
}, handler)
```

### 5. Authentication & Authorization

**JWT Tokens**:
- Secure token generation with strong secret
- Short expiration (1 hour)
- Refresh token rotation
- WebSocket auth with token validation

**Project Access Control**:
```typescript
// Verify user owns project
const result = await query(
  'SELECT id FROM projects WHERE id = $1 AND user_id = $2',
  [projectId, userId]
)

if (result.rows.length === 0) {
  throw new ForbiddenError('Access denied')
}
```

### 6. Audit Logging

**What We Log**:
- All AI generation requests (prompt summary, timestamp, user)
- Compilation events (success/failure, duration)
- File uploads and modifications
- Authentication events
- Access denied attempts

**Log Retention**:
- 90 days for operational logs
- Indefinite for audit/provenance logs
- Daily log rotation and archival

**Example**:
```typescript
await logAuditEvent({
  userId: user.id,
  projectId: project.id,
  action: 'AI_GENERATION',
  details: {
    model: 'gemini-pro',
    promptSummary: 'IEEE paper: Machine Learning',
    sources: ['doc1.pdf', 'doc2.pdf']
  },
  ipAddress: request.ip,
  userAgent: request.headers['user-agent']
})
```

### 7. Data Protection

**Encryption**:
- TLS/HTTPS for all connections (enforced in production)
- Encrypted database connections
- Encrypted object storage (at-rest)

**Data Minimization**:
- Only collect necessary metadata
- No PII unless required
- Automatic cleanup of old temporary files

**Privacy**:
- User data isolated by project ownership
- No cross-user data access
- GDPR/CCPA compliant data export and deletion

### 8. Dependency Security

**Regular Updates**:
```bash
# Check for vulnerabilities
npm audit
npm audit fix

# Update dependencies
npm update
```

**Automated Scanning**:
- Dependabot for GitHub repos
- Snyk or similar for container scanning
- OWASP dependency check in CI/CD

## Incident Response

### If API Key is Leaked

1. **Immediately** revoke the exposed key in Google Cloud Console
2. Generate new key and update backend `.env`
3. Rotate all related secrets (JWT, database passwords)
4. Review audit logs for unauthorized usage
5. Notify affected users if data was compromised

### If Vulnerability is Found

1. Assess severity and impact
2. Develop and test patch
3. Deploy fix with priority based on severity
4. Document in security advisory
5. Notify users if action required

## Reporting Security Issues

**DO NOT** open public GitHub issues for security vulnerabilities.

Email: security@paperstudio.example.com

Include:
- Description of vulnerability
- Steps to reproduce
- Potential impact
- Suggested fix (if any)

We will respond within 48 hours.

## Compliance

### Academic Integrity

- Generation provenance recorded for all AI output
- Faculty audit interface (roadmap)
- Student declaration workflows
- AI detection advisory (not enforcement)

### Data Privacy

- FERPA compliant (student records)
- GDPR compliant (EU users)
- CCPA compliant (California users)

## Security Checklist for Deployment

- [ ] Gemini API key in secure environment variable
- [ ] Database uses strong password and encrypted connection
- [ ] Object storage buckets are private (except public PDF bucket)
- [ ] HTTPS/TLS enabled on all endpoints
- [ ] JWT secret is strong and rotated regularly
- [ ] Rate limiting configured on all routes
- [ ] Compile workers run with user UID 1000 (non-root)
- [ ] Docker containers have resource limits
- [ ] LaTeX compilation uses `-no-shell-escape`
- [ ] Audit logging enabled and monitored
- [ ] Backup and disaster recovery tested
- [ ] Monitoring and alerting configured
- [ ] Security headers set (CSP, HSTS, etc.)
- [ ] Input validation on all endpoints
- [ ] Dependencies scanned for vulnerabilities

## Additional Resources

- [OWASP Top 10](https://owasp.org/www-project-top-ten/)
- [CWE/SANS Top 25](https://cwe.mitre.org/top25/)
- [Docker Security Best Practices](https://docs.docker.com/engine/security/)
- [LaTeX Security Resources](https://tug.org/pracjourn/2009-1/essay-security.html)

