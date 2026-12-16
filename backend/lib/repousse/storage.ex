defmodule Repousse.Storage do
  @moduledoc """
  Uploads to the MinIO (S3-compatible) object store — avatars and project
  cover images share the same public bucket, under different key prefixes.
  Bucket is created and made publicly readable by the `minio-init` job in
  docker-compose, so URLs returned here need no signing to be fetched by
  the browser.
  """

  @max_bytes 5_000_000
  @allowed_content_types %{
    "image/jpeg" => "jpg",
    "image/png" => "png",
    "image/webp" => "webp",
    "image/gif" => "gif"
  }

  # Help-page documents: what the association writes its guides with.
  @document_max_bytes 15_000_000
  @document_content_types Map.merge(@allowed_content_types, %{
                            "application/pdf" => "pdf",
                            "application/msword" => "doc",
                            "application/vnd.openxmlformats-officedocument.wordprocessingml.document" => "docx",
                            "application/vnd.ms-excel" => "xls",
                            "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" => "xlsx",
                            "application/vnd.ms-powerpoint" => "ppt",
                            "application/vnd.openxmlformats-officedocument.presentationml.presentation" => "pptx",
                            "application/vnd.oasis.opendocument.text" => "odt",
                            "application/vnd.oasis.opendocument.spreadsheet" => "ods",
                            "application/vnd.oasis.opendocument.presentation" => "odp"
                          })

  def upload_avatar(%Plug.Upload{} = upload, user_id),
    do: do_upload(upload, "#{user_id}/#{Ecto.UUID.generate()}")

  def upload_project_cover(%Plug.Upload{} = upload, project_id),
    do: do_upload(upload, "projects/#{project_id}/cover/#{Ecto.UUID.generate()}")

  def upload_distribution_event_image(%Plug.Upload{} = upload, event_id),
    do: do_upload(upload, "distributions/#{event_id}/cover/#{Ecto.UUID.generate()}")

  @doc """
  Stores a help-page document. Returns its URL and size. The download keeps
  the uploaded file name, not the random key.
  """
  def upload_academy_document(%Plug.Upload{} = upload, slug) do
    with {:ok, ext} <- validate_document_type(upload.content_type),
         {:ok, size} <- file_size(upload.path),
         :ok <- validate_document_size(size),
         {:ok, binary} <- File.read(upload.path) do
      key = "academy/#{slug}/#{Ecto.UUID.generate()}.#{ext}"
      disposition = "inline; filename*=UTF-8''#{URI.encode(upload.filename || "document.#{ext}", &URI.char_unreserved?/1)}"

      case do_put_object(key, binary, upload.content_type, content_disposition: disposition) do
        {:ok, _} -> {:ok, %{url: public_url(key), size: size}}
        {:error, reason} -> {:error, "Échec de l'upload : #{inspect(reason)}"}
      end
    end
  end

  @doc "Removes a stored file by its public URL. Best effort: a leftover file is harmless."
  def delete_by_url(url) when is_binary(url) do
    prefix = "#{public_base_url()}/#{bucket()}/"

    if String.starts_with?(url, prefix) do
      bucket() |> ExAws.S3.delete_object(String.replace_prefix(url, prefix, "")) |> ExAws.request()
    end

    :ok
  end

  defp do_upload(%Plug.Upload{} = upload, key_prefix) do
    with {:ok, ext} <- validate_content_type(upload.content_type),
         {:ok, size} <- file_size(upload.path),
         :ok <- validate_size(size),
         {:ok, binary} <- File.read(upload.path) do
      key = "#{key_prefix}.#{ext}"

      case do_put_object(key, binary, upload.content_type) do
        {:ok, _} -> {:ok, public_url(key)}
        {:error, reason} -> {:error, "Échec de l'upload : #{inspect(reason)}"}
      end
    end
  end

  defp do_put_object(key, binary, content_type, opts \\ []) do
    bucket()
    |> ExAws.S3.put_object(key, binary, [content_type: content_type] ++ opts)
    |> ExAws.request()
  end

  defp validate_document_type(content_type) do
    case Map.fetch(@document_content_types, content_type) do
      {:ok, ext} -> {:ok, ext}
      :error -> {:error, "Format non supporté (PDF, Word, Excel, PowerPoint, LibreOffice ou image)"}
    end
  end

  defp validate_document_size(size) when size <= @document_max_bytes, do: :ok
  defp validate_document_size(_size), do: {:error, "Fichier trop volumineux (15 Mo maximum)"}

  defp validate_content_type(content_type) do
    case Map.fetch(@allowed_content_types, content_type) do
      {:ok, ext} -> {:ok, ext}
      :error -> {:error, "Format d'image non supporté (jpeg, png, webp, gif uniquement)"}
    end
  end

  defp file_size(path) do
    case File.stat(path) do
      {:ok, %{size: size}} -> {:ok, size}
      {:error, reason} -> {:error, "Fichier illisible : #{inspect(reason)}"}
    end
  end

  defp validate_size(size) when size <= @max_bytes, do: :ok
  defp validate_size(_size), do: {:error, "Image trop volumineuse (5 Mo maximum)"}

  defp public_url(key), do: "#{public_base_url()}/#{bucket()}/#{key}"

  defp bucket, do: Application.fetch_env!(:repousse, :minio)[:avatars_bucket]
  defp public_base_url, do: Application.fetch_env!(:repousse, :minio)[:public_url]
end
