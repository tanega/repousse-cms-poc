defmodule Repousse.Impact.CommuneGeocoder do
  @moduledoc """
  Places a commune at its centre from the national address file.
  A historical gift has a postal code and a city, not a garden coordinate.
  """

  def locate(city, postal_code) when is_binary(city) do
    impl().locate(city, postal_code)
  end

  def locate(_, _), do: :error

  defp impl do
    Application.get_env(:repousse, :commune_geocoder, __MODULE__.Ban)
  end
end

defmodule Repousse.Impact.CommuneGeocoder.Ban do
  @moduledoc false

  def locate(city, postal_code) do
    case search(city, postal_code, true) do
      {:ok, coords} -> {:ok, coords}
      :error -> search(city, postal_code, false)
    end
  end

  defp search(city, postal_code, municipality?) do
    params = [q: city, limit: 1]
    params = if municipality?, do: Keyword.put(params, :type, "municipality"), else: params
    params = if is_binary(postal_code) and postal_code != "", do: Keyword.put(params, :postcode, postal_code), else: params

    case Req.get("https://api-adresse.data.gouv.fr/search/",
           params: params,
           headers: [{"user-agent", "repousse"}],
           retry: false,
           receive_timeout: 4_000
         ) do
      {:ok, %{status: 200, body: %{"features" => [%{"geometry" => %{"coordinates" => [lng, lat]}} | _]}}}
      when is_number(lng) and is_number(lat) ->
        {:ok, %{lat: lat / 1, lng: lng / 1}}

      _ ->
        :error
    end
  end
end

defmodule Repousse.Impact.CommuneGeocoder.Noop do
  @moduledoc false
  def locate(_city, _postal_code), do: :error
end
