defmodule Repousse.Integrations.Workers.HelloassoSyncWorker do
  @moduledoc """
  Asks HelloAsso which existing accounts paid this year and marks their
  adhesion as current. Missing API credentials are not a failure: the
  association adds them on the server, not in the repository.
  """
  use Oban.Worker, queue: :helloasso, max_attempts: 3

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
