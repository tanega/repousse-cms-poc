defmodule Repousse.Integrations.Workers.HelloassoSyncWorker do
  @moduledoc """
  Asks HelloAsso which existing accounts paid this year and marks their
  adhesion as current. Missing API credentials are not a failure: the
  association adds them on the server, not in the repository.
  """
  # One sync at a time is enough: sign-ups and HelloAsso notifications that
  # arrive while one is waiting or running are covered by it, since it reads
  # the accounts only once HelloAsso has listed the payments.
  use Oban.Worker,
    queue: :helloasso,
    max_attempts: 3,
    unique: [period: 60, states: :incomplete]

  require Logger
  alias Repousse.Integrations.Helloasso

  @impl Oban.Worker
  def perform(%Oban.Job{}) do
    case Helloasso.sync_current_year() do
      {:ok, _} -> :ok
      {:error, :not_configured} -> :ok
      {:error, reason} ->
        Logger.error("HelloAsso sync failed: #{inspect(reason)}")
        {:error, reason}
    end
  end
end
