// ════════════════════════════════════════════════════
//  CLEARPATH — env.js
//  Frontend environment config.
//
//  These values are public by design: the Supabase anon key only allows what
//  the database's Row Level Security policies permit. Never put a service-role
//  key or any other secret in this file.
//
//  Load order in every app page <head>:
//    <script src="env.js"></script>
//    <script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
//    <script src="assets/auth.js"></script>
//    <script src="assets/shared.js"></script>
// ════════════════════════════════════════════════════

window.ENV = {
  SUPABASE_URL:      'https://ivcnlmrnkvphcdwnplyx.supabase.co',
  SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml2Y25sbXJua3ZwaGNkd25wbHl4Iiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM3NzI1MTksImV4cCI6MjA5OTM0ODUxOX0.8hcuYxxqa0cZtLq4lItFGt30shB1_e6Ly3GUq-na1QI',
  APP_URL:           'https://clearedpath.co.uk'
}
