defmodule RepousseWeb.Admin.AcademyControllerTest do
  use RepousseWeb.ConnCase, async: false

  import Repousse.Factory

  alias Repousse.Academy
  alias Repousse.Academy.Attachment
  alias Repousse.AuthHelper
  alias Repousse.Repo

  @table :hanko_jwks

  setup %{conn: conn} do
    {private_map, public_map} = AuthHelper.generate_jwk()
    :ets.insert(@table, {:keys, [public_map]})
    on_exit(fn -> :ets.delete_all_objects(@table) end)

    %{conn: conn, private_map: private_map}
  end

  defp authed(conn, user, private_map) do
    Plug.Conn.put_req_header(conn, "authorization", "Bearer #{AuthHelper.sign(user, private_map)}")
  end

  # Stored outside the bucket, so removing it never calls the object store.
  defp attach(slug, name) do
    Repo.insert!(%Attachment{page_slug: slug, name: name, url: "https://files.example.test/#{name}", size: 1200})
  end

  test "members read a help page with its documents", %{conn: conn, private_map: pm} do
    attach("guide", "guide-plantation.pdf")

    conn = conn |> authed(insert(:user), pm) |> get(~p"/api/v1/academy/guide")

    assert %{"data" => %{"slug" => "guide", "attachments" => [%{"name" => "guide-plantation.pdf", "size" => 1200}]}} =
             json_response(conn, 200)
  end

  test "an executable is refused", %{conn: conn, private_map: pm} do
    path = Path.join(System.tmp_dir!(), "academy-test.exe")
    File.write!(path, "MZ")
    on_exit(fn -> File.rm(path) end)
    upload = %Plug.Upload{path: path, content_type: "application/x-msdownload", filename: "outil.exe"}

    conn =
      conn
      |> authed(insert(:admin_user), pm)
      |> post(~p"/api/v1/admin/academy/guide/attachments", %{"file" => upload})

    assert %{"error" => error} = json_response(conn, 400)
    assert error =~ "Format non supporté"
    assert Academy.list_attachments("guide") == []
  end

  test "a member cannot add a document", %{conn: conn, private_map: pm} do
    upload = %Plug.Upload{path: "/dev/null", content_type: "application/pdf", filename: "x.pdf"}

    conn = conn |> authed(insert(:user), pm) |> post(~p"/api/v1/admin/academy/guide/attachments", %{"file" => upload})

    assert json_response(conn, 403)
  end

  test "an admin removes a document", %{conn: conn, private_map: pm} do
    attachment = attach("tutoriel", "fiche-taille.pdf")

    conn = conn |> authed(insert(:admin_user), pm) |> delete(~p"/api/v1/admin/academy/attachments/#{attachment.id}")

    assert response(conn, 204)
    assert Academy.list_attachments("tutoriel") == []
  end
end
