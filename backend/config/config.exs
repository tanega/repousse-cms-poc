# This file is responsible for configuring your application
# and its dependencies with the aid of the Config module.
#
# This configuration file is loaded before any dependency and
# is restricted to this project.

# General application configuration
import Config

config :repousse,
  ecto_repos: [Repousse.Repo],
  generators: [timestamp_type: :utc_datetime, binary_id: true]

config :repousse, :hanko,
  api_url: System.get_env("HANKO_API_URL", "http://auth.localhost"),
  admin_url: System.get_env("HANKO_ADMIN_URL", "http://localhost:8001"),
  jwks_url: System.get_env("HANKO_API_URL", "http://auth.localhost") <> "/.well-known/jwks.json"

config :repousse, Oban,
  repo: Repousse.Repo,
  plugins: [
    Oban.Plugins.Pruner,
    {Oban.Plugins.Cron, crontab: [{"0 */6 * * *", Repousse.Integrations.Workers.HelloassoSyncWorker}]}
  ],
  queues: [default: 10, helloasso: 2, email: 5]

# NOTE: cors_plug reads its config flat off the `:cors_plug` app env
# (`Application.get_all_env(:cors_plug)` inside `CORSPlug.init/1`) — nesting
# it under a `CORSPlug` key (as `config :cors_plug, CORSPlug, ...` would)
# silently no-ops and falls back to the library default (`origin: "*"`).
#
# `origin` is a captured function (see RepousseWeb.CorsOrigins), not a
# literal list — CORSPlug.init/1 runs at router *compile* time, so a literal
# list here could never be overridden by config/runtime.exs's CORS_ORIGIN
# (which only runs at boot). The function defers the actual origin lookup
# to request time.
config :cors_plug,
  origin: &RepousseWeb.CorsOrigins.list/0,
  max_age: 86400,
  methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
  headers: ["Authorization", "Content-Type", "Accept"]

config :repousse,
  cors_allowed_origins: ["http://www.localhost", "http://localhost:3000", "http://localhost:3002"]

# Inbox that receives pending profile and species requests. Override with
# OPS_NOTIFICATION_EMAIL in the environment when the address changes.
config :repousse, :ops_notification_email, "desnouvelles.repousse@gmail.com"

# HelloAsso client credentials are set on the server (HELLOASSO_CLIENT_ID,
# HELLOASSO_CLIENT_SECRET). They are not stored in the repository.
config :repousse, :helloasso,
  api_base: "https://api.helloasso.com",
  org_slug: "repousse",
  client_id: nil,
  client_secret: nil

# Configure the endpoint
config :repousse, RepousseWeb.Endpoint,
  url: [host: "localhost"],
  adapter: Bandit.PhoenixAdapter,
  render_errors: [
    formats: [json: RepousseWeb.ErrorJSON],
    layout: false
  ],
  pubsub_server: Repousse.PubSub,
  live_view: [signing_salt: "aNgOBwAV"]

# Configure the mailer
#
# By default it uses the "Local" adapter which stores the emails
# locally. You can see the emails in your browser, at "/dev/mailbox".
#
# For production it's recommended to configure a different adapter
# at the `config/runtime.exs`.
config :repousse, Repousse.Mailer, adapter: Swoosh.Adapters.Local

# Configure Elixir's Logger
config :logger, :default_formatter,
  format: "$time $metadata[$level] $message\n",
  metadata: [:request_id]

# Use Jason for JSON parsing in Phoenix
config :phoenix, :json_library, Jason

# Import environment specific config. This must remain at the bottom
# of this file so it overrides the configuration defined above.
import_config "#{config_env()}.exs"
