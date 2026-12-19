defmodule RepousseWeb.Router do
  use RepousseWeb, :router

  pipeline :api do
    plug :accepts, ["json"]
    plug CORSPlug
    plug OpenApiSpex.Plug.PutApiSpec, module: RepousseWeb.ApiSpec
  end

  pipeline :authenticated do
    plug RepousseWeb.Plugs.AuthPlug
    plug RepousseWeb.Plugs.LoadCurrentUserPlug
  end

  pipeline :admin do
    plug RepousseWeb.Plugs.RequireRolePlug, role: :admin
  end

  scope "/health", RepousseWeb do
    get "/alive", HealthController, :alive
    get "/ready", HealthController, :ready
  end

  scope "/api/v1", RepousseWeb do
    pipe_through [:api, :authenticated]

    # Current user
    get "/academy/:slug", AcademyController, :show
    get "/me", AccountsController, :me
    put "/me", AccountsController, :update_me
    put "/me/avatar", AccountsController, :update_avatar
    put "/me/visibility", AccountsController, :update_visibility
    get "/me/profiles", AccountsController, :profiles
    put "/me/profiles", AccountsController, :update_profiles
    put "/me/profiles/:profile_type", AccountsController, :update_profile_details
    post "/me/profiles/:profile_type/request", AccountsController, :request_profile
    post "/me/membership/check", AccountsController, :check_membership

    # In-app notification centre
    get "/me/notifications", NotificationController, :index
    get "/me/notifications/unread_count", NotificationController, :unread_count
    post "/me/notifications/read_all", NotificationController, :read_all
    post "/me/notifications/:id/read", NotificationController, :read

    # Requests to add a missing plant to the reference list
    get "/me/taxon_requests", TaxonRequestController, :mine
    post "/me/taxon_requests", TaxonRequestController, :create

    # Nurseries (epic-03 US-PROFIL-11) — Famille d'accueil plant reserves
    get "/me/nurseries", NurseryController, :mine
    get "/me/cle_des_champs", NurseryController, :my_deposits
    get "/adoptants", NurseryController, :search_adoptants
    post "/me/nurseries", NurseryController, :create
    put "/me/nurseries/:id", NurseryController, :update
    delete "/me/nurseries/:id", NurseryController, :archive
    post "/me/nurseries/:nursery_id/plants", NurseryController, :add_plant
    delete "/me/nurseries/:nursery_id/plants/:id", NurseryController, :delete_plant
    post "/me/nurseries/:nursery_id/plants/:id/deposit", NurseryController, :deposit
    post "/me/nurseries/:nursery_id/plants/:id/direct", NurseryController, :direct_gift

    # Member-facing profile page
    get "/members/:id", MemberController, :show

    # Distributions (read + reserve)
    get "/distributions", DistributionController, :index
    get "/distributions/:id", DistributionController, :show
    get "/distributions/:id/slots", DistributionController, :slots
    get "/distributions/:id/stocks", DistributionController, :stocks
    post "/distributions/:id/reservations", ReservationController, :create
    get "/distributions/:id/reservations/mine", ReservationController, :mine
    get "/distributions/:distribution_id/handovers", ReservationController, :handovers
    post "/distributions/:distribution_id/reservations/:id/handover", ReservationController, :handover
    delete "/distributions/:distribution_id/reservations/:id", ReservationController, :cancel
    post "/distributions/:id/waitlist", WaitlistController, :join
    get "/distributions/:id/waitlist/mine", WaitlistController, :mine
    delete "/distributions/:id/waitlist", WaitlistController, :leave

    # Admin — distribution management
    scope "/admin", Admin, as: :admin do
      pipe_through :admin

      get "/cle_des_champs", CleDesChampsController, :index
      post "/cle_des_champs", CleDesChampsController, :create
      patch "/cle_des_champs/:id", CleDesChampsController, :update
      delete "/cle_des_champs/:id", CleDesChampsController, :delete
      post "/distributions/:distribution_id/stocks/from_cle_des_champs", CleDesChampsController, :allocate
      get "/impact", ImpactController, :show
      post "/impact/gifts", ImpactController, :create_gift
      post "/impact/hedges", ImpactController, :create_hedge
      put "/impact/hedges/:id", ImpactController, :update_hedge
      delete "/impact/hedges/:id", ImpactController, :delete_hedge
      post "/impact/sheet", ImpactController, :import_sheet
      post "/helloasso/sync", HelloassoController, :sync
      get "/academy", AcademyController, :index
      put "/academy/:slug", AcademyController, :update
      post "/academy/:slug/attachments", AcademyController, :create_attachment
      delete "/academy/attachments/:id", AcademyController, :delete_attachment
      resources "/distributions", DistributionController, except: [:new, :edit]
      patch "/distributions/:id/cover_image", DistributionController, :update_cover_image
      post "/distributions/:id/publish", DistributionController, :publish
      post "/distributions/:id/close", DistributionController, :close
      resources "/distributions/:distribution_id/slots", SlotController, except: [:new, :edit]

      resources "/distributions/:distribution_id/stocks", StockController,
        except: [:new, :edit, :show]

      get "/distributions/:distribution_id/attendees", DistributionController, :attendees

      put "/distributions/:distribution_id/validate/:reservation_id",
          ReservationController,
          :validate
    end

    # Planting projects
    get "/projects", ProjectController, :index
    get "/projects/:id", ProjectController, :show
    post "/projects", ProjectController, :create
    put "/projects/:id", ProjectController, :update
    patch "/projects/:id/cover_image", ProjectController, :update_cover_image
    delete "/projects/:id", ProjectController, :archive
    get "/projects/:id/members", ProjectController, :members
    post "/projects/:id/invitations", ProjectController, :invite
    put "/projects/:id/members/:user_id", ProjectController, :update_member
    delete "/projects/:id/members/:user_id", ProjectController, :remove_member
    post "/projects/:id/media", ProjectController, :upload_media
    delete "/projects/:id/media/:media_id", ProjectController, :delete_media
    get "/projects/:id/distribution_reservations", ProjectController, :distribution_reservations
    get "/projects/:id/plantings", ProjectController, :plantings
    get "/projects/:id/tree_reports", ProjectController, :tree_reports
    post "/projects/:id/tree_reports", ProjectController, :add_tree_report
    get "/projects/:id/journal", ProjectController, :journal
    post "/projects/:id/journal", ProjectController, :add_journal_entry
    put "/projects/:project_id/journal/:entry_id", ProjectController, :update_journal_entry
    delete "/projects/:project_id/journal/:entry_id", ProjectController, :delete_journal_entry

    # Taxa
    # /taxa/categories must be declared before the /taxa/:id wildcard below,
    # or Phoenix matches it as TaxonController.show with id="categories".
    get "/taxa", TaxonController, :index
    get "/taxa/categories", TaxonCategoryController, :index
    get "/taxa/:id", TaxonController, :show

    scope "/admin", Admin, as: :admin do
      pipe_through :admin

      resources "/taxa/categories", TaxonCategoryController, except: [:new, :edit, :show]
      resources "/taxa", TaxonController, except: [:new, :edit]
      get "/taxa/:id/versions", TaxonController, :versions
      post "/taxa/:id/restore/:version_id", TaxonController, :restore
    end

    # Taxon requests for managers (admins + taxon editors): authorized in the
    # controller via Taxa.Policy, so no :admin pipeline here.
    scope "/admin", Admin, as: :admin do
      get "/taxon_requests", TaxonRequestController, :index
      get "/taxon_requests/count", TaxonRequestController, :count
      post "/taxon_requests/:id/approve", TaxonRequestController, :approve
      post "/taxon_requests/:id/reject", TaxonRequestController, :reject
    end

    # Dashboard
    get "/dashboard/indicators", DashboardController, :indicators
    get "/dashboard/co2", DashboardController, :co2
    get "/dashboard/map/distributions", DashboardController, :map_distributions
    get "/dashboard/map/projects", DashboardController, :map_projects
    get "/dashboard/map/nurseries", DashboardController, :map_nurseries
    get "/dashboard/map/gifts", DashboardController, :map_gifts
    get "/dashboard/calendar", DashboardController, :calendar
    get "/dashboard/exports/:type", DashboardController, :export

    # Users admin
    scope "/admin", Admin, as: :admin do
      pipe_through :admin

      get "/nurseries", NurseryController, :index

      get "/profile_requests", ProfileRequestController, :index
      get "/profile_requests/count", ProfileRequestController, :count
      post "/profile_requests/:id/approve", ProfileRequestController, :approve
      post "/profile_requests/:id/reject", ProfileRequestController, :reject

      resources "/users", UserController, only: [:index, :show, :create, :update, :delete]
      post "/users/:id/suspend", UserController, :suspend
      post "/users/:id/activate", UserController, :activate
      patch "/users/:id/role", UserController, :update_role
      patch "/users/:id/handover_volunteer", UserController, :update_handover_volunteer
    end
  end

  # Public — guest account creation from the distribution form, no auth
  scope "/api/v1/public", RepousseWeb do
    pipe_through :api

    post "/accounts", PublicAccountController, :create_or_check
  end

  # OpenAPI spec (generated from controller `operation/2` specs)
  scope "/api/v1" do
    pipe_through :api

    get "/openapi", OpenApiSpex.Plug.RenderSpec, []
  end

  # Public webhooks — no auth
  scope "/webhooks", RepousseWeb do
    pipe_through :api

    post "/helloasso", WebhookController, :helloasso
  end

  # Options preflight for CORS
  scope "/" do
    options "/*path", RepousseWeb.CorsController, :preflight
  end

  if Application.compile_env(:repousse, :dev_routes) do
    import Phoenix.LiveDashboard.Router

    scope "/dev" do
      pipe_through [:fetch_session, :protect_from_forgery]

      live_dashboard "/dashboard", metrics: RepousseWeb.Telemetry
      forward "/mailbox", Plug.Swoosh.MailboxPreview
    end

    scope "/api/v1" do
      pipe_through :api

      get "/swaggerui", OpenApiSpex.Plug.SwaggerUI, path: "/api/v1/openapi"
    end
  end
end
