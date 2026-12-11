defmodule Repousse.Integrations.HelloassoEnvTest do
  use ExUnit.Case, async: false

  alias Repousse.Integrations.Helloasso

  @keys ~w(
    HELLOASSO_API_BASE
    HELLOASSO_API_URL
    HELLOASSO_API_KEY
    HELLOASSO_ORG_SLUG
    HELLOASSO_CLIENT_ID
    HELLOASSO_CLIENT_SECRET
  )

  setup do
    previous = Map.new(@keys, &{&1, System.get_env(&1)})
    on_exit(fn -> Enum.each(previous, fn {key, value} -> restore(key, value) end) end)
    Enum.each(@keys, &System.delete_env/1)
    :ok
  end

  test "the client id and secret are read under their current names" do
    System.put_env("HELLOASSO_CLIENT_ID", "prod-id")
    System.put_env("HELLOASSO_CLIENT_SECRET", "prod-secret")

    config = Helloasso.from_system_env()

    assert config.client_id == "prod-id"
    assert config.client_secret == "prod-secret"
    assert config.api_base == "https://api.helloasso.com"
    assert config.org_slug == "repousse"
  end

  test "the older image variables are used when the current names are empty" do
    System.put_env("HELLOASSO_CLIENT_ID", "")
    System.put_env("HELLOASSO_CLIENT_SECRET", "  ")
    System.put_env("HELLOASSO_API_URL", "legacy-id")
    System.put_env("HELLOASSO_API_KEY", "legacy-secret")

    config = Helloasso.from_system_env()

    assert config.client_id == "legacy-id"
    assert config.client_secret == "legacy-secret"
    assert config.api_base == "https://api.helloasso.com"
  end

  test "a URL in the older variable selects the API host, not the client id" do
    System.put_env("HELLOASSO_CLIENT_ID", "prod-id")
    System.put_env("HELLOASSO_CLIENT_SECRET", "prod-secret")
    System.put_env("HELLOASSO_API_URL", "https://api.helloasso-sandbox.com")

    config = Helloasso.from_system_env()

    assert config.client_id == "prod-id"
    assert config.api_base == "https://api.helloasso-sandbox.com"
  end

  defp restore(key, nil), do: System.delete_env(key)
  defp restore(key, value), do: System.put_env(key, value)
end
