defmodule Repousse.Integrations.HelloassoTest do
  use Repousse.DataCase, async: false

  import Repousse.Factory

  alias Repousse.Accounts.User
  alias Repousse.Integrations.Helloasso
  alias Repousse.Repo

  @stub Repousse.HelloassoAPI

  setup do
    previous = Application.get_env(:repousse, :helloasso)
    previous_opts = Application.get_env(:repousse, :helloasso_req_options)
    Helloasso.reset_cache()

    Application.put_env(:repousse, :helloasso,
      api_base: "https://api.helloasso.com",
      org_slug: "repousse",
      client_id: "client-id",
      client_secret: "client-secret"
    )

    Application.put_env(:repousse, :helloasso_req_options, plug: {Req.Test, @stub})

    on_exit(fn ->
      Helloasso.reset_cache()
      restore(:helloasso, previous)
      restore(:helloasso_req_options, previous_opts)
    end)

    :ok
  end

  test "marks an existing account paid this year and ignores unknown payers" do
    year = Date.utc_today().year
    user = insert(:user, email: "membre@example.com", membership_year: year - 1, adhesion_active: false)

    Req.Test.stub(@stub, fn conn ->
      case conn.request_path do
        "/oauth2/token" ->
          Req.Test.json(conn, %{"access_token" => "tok", "refresh_token" => "ref", "expires_in" => 1800})

        "/v5/organizations/repousse/payments" ->
          Req.Test.json(conn, %{
            "data" => [
              payment("Membre@example.com", year),
              payment("inconnu@example.com", year),
              payment("membre@example.com", year - 1)
            ],
            "pagination" => %{}
          })
      end
    end)

    assert {:ok, %{updated: 1, payments: 3}} = Helloasso.sync_current_year()

    updated = Repo.get!(User, user.id)
    assert updated.membership_year == year
    assert updated.adhesion_active
    refute Repo.get_by(User, email: "inconnu@example.com")
  end

  test "matches Gmail addresses with or without dots or a + suffix" do
    year = Date.utc_today().year
    gmail =
      insert(:user, email: "lenny.demu@gmail.com", membership_year: nil, adhesion_active: false)

    other =
      insert(:user,
        email: "jean.dupont@example.com",
        membership_year: nil,
        adhesion_active: false
      )

    stub_payments([
      payment("LennyDemu+asso@googlemail.com", year),
      payment("jeandupont@example.com", year)
    ])

    assert {:ok, %{updated: 1}} = Helloasso.sync_current_year()

    assert Repo.get!(User, gmail.id).adhesion_active
    refute Repo.get!(User, other.id).adhesion_active
  end

  test "counts membership payments only, not donations or event tickets" do
    year = Date.utc_today().year
    user =
      insert(:user, email: "donateur@example.com", membership_year: nil, adhesion_active: false)

    stub_payments([
      payment("donateur@example.com", year, "Donation"),
      payment("donateur@example.com", year, "Event"),
      Map.delete(payment("donateur@example.com", year), "order")
    ])

    assert {:ok, %{updated: 0, payments: 3}} = Helloasso.sync_current_year()

    updated = Repo.get!(User, user.id)
    refute updated.adhesion_active
    assert updated.membership_year == nil
  end

  test "an adhesion form made as a plain payment form counts by its address" do
    year = Date.utc_today().year
    user = insert(:user, email: "adherente@example.com", membership_year: nil, adhesion_active: false)

    stub_payments([
      put_in(payment("adherente@example.com", year, "PaymentForm"), ["order", "formSlug"], "adhesion-#{year}-famille"),
      put_in(payment("adherente@example.com", year, "PaymentForm"), ["order", "formSlug"], "tote-bag")
    ])

    assert {:ok, %{updated: 1}} = Helloasso.sync_current_year()
    assert Repo.get!(User, user.id).adhesion_active
  end

  test "a check right after a sync does not read HelloAsso again" do
    parent = self()

    Req.Test.stub(@stub, fn conn ->
      case conn.request_path do
        "/oauth2/token" ->
          Req.Test.json(conn, %{"access_token" => "tok", "expires_in" => 1800})

        "/v5/organizations/repousse/payments" ->
          send(parent, :payments_read)
          Req.Test.json(conn, %{"data" => [], "pagination" => %{}})
      end
    end)

    assert {:ok, %{updated: 0}} = Helloasso.sync_unless_recent()
    assert_received :payments_read
    assert {:ok, :recent} = Helloasso.sync_unless_recent()
    refute_received :payments_read
  end

  test "retries the payment list with fewer filters when HelloAsso returns 400" do
    year = Date.utc_today().year
    parent = self()

    Req.Test.stub(@stub, fn conn ->
      case conn.request_path do
        "/oauth2/token" ->
          Req.Test.json(conn, %{"access_token" => "tok", "expires_in" => "1800"})

        "/v5/organizations/repousse/payments" ->
          conn = Plug.Conn.fetch_query_params(conn)
          send(parent, {:query, conn.query_params})

          if conn.query_params["pageSize"] do
            conn
            |> Plug.Conn.put_status(400)
            |> Req.Test.json(%{
              "errors" => [%{"message" => "La taille de la page demandée doit être comprise entre 1 et 20"}]
            })
          else
            Req.Test.json(conn, %{"data" => [], "pagination" => %{}})
          end
      end
    end)

    assert {:ok, %{updated: 0, payments: 0}} = Helloasso.sync_current_year()
    assert_received {:query, %{"pageSize" => "20", "from" => from}}
    assert from == "#{year}-01-01T00:00:00"
    assert_received {:query, %{"pageSize" => "20"} = second}
    refute Map.has_key?(second, "from")
    assert_received {:query, params}
    refute Map.has_key?(params, "pageSize")
  end

  test "surfaces the HelloAsso error instead of a bare status" do
    Req.Test.stub(@stub, fn conn ->
      conn
      |> Plug.Conn.put_status(400)
      |> Req.Test.json(%{
        "error" => "invalid_request",
        "error_description" => "Missing mandatory parameter grant_type"
      })
    end)

    assert {:error, {:http, 400, "Missing mandatory parameter grant_type"}} = Helloasso.sync_current_year()

    message = Helloasso.explain_error({:http, 400, "Missing mandatory parameter grant_type"})
    assert message == "HelloAsso a refusé la synchronisation : Missing mandatory parameter grant_type"
  end

  defp stub_payments(payments) do
    Req.Test.stub(@stub, fn conn ->
      case conn.request_path do
        "/oauth2/token" ->
          Req.Test.json(conn, %{
            "access_token" => "tok",
            "refresh_token" => "ref",
            "expires_in" => 1800
          })

        "/v5/organizations/repousse/payments" ->
          Req.Test.json(conn, %{"data" => payments, "pagination" => %{}})
      end
    end)
  end

  defp payment(email, year, form_type \\ "Membership") do
    %{
      "date" => "#{year}-06-01T12:00:00+02:00",
      "state" => "Authorized",
      "payer" => %{"email" => email},
      "order" => %{"formType" => form_type}
    }
  end

  defp restore(key, nil), do: Application.delete_env(:repousse, key)
  defp restore(key, value), do: Application.put_env(:repousse, key, value)
end
