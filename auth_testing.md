# Auth Testing Playbook (i-academy LMS)

- Sessions: opaque token in `user_sessions` (fields: session_token, user_id, expires_at). Cookie `session_token` (httpOnly, secure, samesite=none).
- Users: `users` collection, custom `id` field (e.g. user_xxx); `_id` never returned.
- Roles: `student` is self-selected (POST /api/auth/start-student). `teacher`/`admin` ONLY from `staff_allowlist` (re-synced on every request).
- Password login for test accounts: see /app/memory/test_credentials.md
- Google login (Emergent): redirect to https://auth.emergentagent.com/?redirect=<origin>/dashboard, frontend posts session_id to /api/auth/google/session.

## Create a Google-style test session manually
mongosh --eval "
use('test_database');
var uid='user_gtest'+Date.now(); var tok='test_session_'+Date.now();
db.users.insertOne({id:uid,email:'test.google.'+Date.now()+'@example.com',name:'G Test',roles:[],is_test:true,created_at:new Date(),updated_at:new Date()});
db.user_sessions.insertOne({user_id:uid,session_token:tok,expires_at:new Date(Date.now()+7*864e5),created_at:new Date()});
print(tok);"

## Browser: set cookie session_token=<token> (domain of app, path /, secure, sameSite None) then open /dashboard
