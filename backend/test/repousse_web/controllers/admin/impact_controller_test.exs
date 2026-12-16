defmodule RepousseWeb.Admin.ImpactControllerTest do
  use RepousseWeb.ConnCase, async: false

  import Repousse.Factory

  alias Repousse.AuthHelper
  alias Repousse.Impact

  @table :hanko_jwks

  setup %{conn: conn} do
    {private_map, public_map} = AuthHelper.generate_jwk()
    :ets.insert(@table, {:keys, [public_map]})
    on_exit(fn -> :ets.delete_all_objects(@table) end)

    {:ok, hedge} = Impact.create_hedge(%{"name" => "Ferme des Noues", "length_m" => 155, "survival_rate" => 100})

    %{conn: conn, private_map: private_map, hedge: hedge}
  end

  defp authed(conn, user, private_map) do
    Plug.Conn.put_req_header(conn, "authorization", "Bearer #{AuthHelper.sign(user, private_map)}")
  end

  describe "PUT /admin/impact/hedges/:id" do
    test "an admin corrects the survival rate after a hard summer", %{conn: conn, private_map: pm, hedge: hedge} do
      conn =
        conn
        |> authed(insert(:admin_user), pm)
        |> put(~p"/api/v1/admin/impact/hedges/#{hedge.id}", %{"hedge" => %{"survival_rate" => 30}})

      assert %{"data" => %{"survival_rate" => 30, "name" => "Ferme des Noues"}} = json_response(conn, 200)
    end

    test "rejects a rate above 100 %", %{conn: conn, private_map: pm, hedge: hedge} do
      conn =
        conn
        |> authed(insert(:admin_user), pm)
        |> put(~p"/api/v1/admin/impact/hedges/#{hedge.id}", %{"hedge" => %{"survival_rate" => 130}})

      assert json_response(conn, 422)
      assert Impact.get_hedge(hedge.id).survival_rate == 100
    end

    test "a member cannot change a hedge", %{conn: conn, private_map: pm, hedge: hedge} do
      conn =
        conn
        |> authed(insert(:user), pm)
        |> put(~p"/api/v1/admin/impact/hedges/#{hedge.id}", %{"hedge" => %{"survival_rate" => 0}})

      assert json_response(conn, 403)
      assert Impact.get_hedge(hedge.id).survival_rate == 100
    end
  end

  describe "DELETE /admin/impact/hedges/:id" do
    test "an admin removes a duplicate", %{conn: conn, private_map: pm, hedge: hedge} do
      conn = conn |> authed(insert(:admin_user), pm) |> delete(~p"/api/v1/admin/impact/hedges/#{hedge.id}")

      assert response(conn, 204)
      assert is_nil(Impact.get_hedge(hedge.id))
    end

    test "an unknown hedge is a 404", %{conn: conn, private_map: pm} do
      conn = conn |> authed(insert(:admin_user), pm) |> delete(~p"/api/v1/admin/impact/hedges/#{Ecto.UUID.generate()}")

      assert json_response(conn, 404)
    end
  end
end
