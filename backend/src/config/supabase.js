const { createClient } = require("@supabase/supabase-js");
require("dotenv").config();

// validate required environment variables
const requiredEnvVars = [
  "SUPABASE_URL",
  "SUPABASE_ANON_KEY",
  "SUPABASE_SERVICE_ROLE_KEY",
];
const missingEnvVars = requiredEnvVars.filter((envVar) => !process.env[envVar]);

if (missingEnvVars.length > 0) {
  throw new Error(
    `Missing required environment variables: ${missingEnvVars.join(", ")}`
  );
}

// Supabase client with anon key (for client-side operations)
// Note: In Node.js, we disable browser-specific features
const supabase = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_ANON_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
      storage: null, // Disable storage in Node.js
      storageKey: "supabase.auth.token",
      flowType: "implicit",
    },
  }
);

// Supabase admin client with service role key (for server-side operations)
const supabaseAdmin = createClient(
  process.env.SUPABASE_URL,
  process.env.SUPABASE_SERVICE_ROLE_KEY,
  {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      storage: null, // Disable storage in Node.js
      storageKey: "supabase.auth.token",
      flowType: "implicit",
    },
  }
);

// connection function test
const testConnection = async () => {
  try {
    const { data, error } = await supabase
      .from("dokumenti")
      .select("count")
      .limit(1);
    if (error && error.code !== "PGRST116") {
      // PGRST116 is "relation does not exist" - expected if tables aren't created yet
      console.error("Supabase connection test failed:", error);
      return false;
    }
    console.log("✅ Supabase connection successful");
    return true;
  } catch (error) {
    console.error("❌ Supabase connection failed:", error.message);
    return false;
  }
};

/**
 * Factory function to create new Supabase client instances
 * Used by middleware to create isolated client instances
 * Note: For Node.js environment, we use minimal auth config to avoid window errors
 */
const createSupabaseClient = () => {
  return createClient(process.env.SUPABASE_URL, process.env.SUPABASE_ANON_KEY, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
      detectSessionInUrl: false,
      storage: null, // Disable storage in Node.js
      storageKey: "supabase.auth.token",
      flowType: "implicit",
    },
  });
};

module.exports = {
  supabase,
  supabaseAdmin,
  testConnection,
  createClient: createSupabaseClient,
};
