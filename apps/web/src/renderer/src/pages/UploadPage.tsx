import { useRef, useState } from 'react'

function UploadPage(): React.JSX.Element {
  const [files, setFiles] = useState<File[]>([])
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)

  const inputRef = useRef<HTMLInputElement>(null)

  function handleFiles(newFiles: FileList | null): void {
    if (!newFiles) return

    const selectedFiles = Array.from(newFiles)

    setFiles((currentFiles) => [...currentFiles, ...selectedFiles])
  }

  function handleRemoveFile(indexToRemove: number): void {
    setFiles((currentFiles) =>
      currentFiles.filter((_, index) => index !== indexToRemove)
    )
  }

  function handleDragOver(event: React.DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setIsDragging(true)
  }

  function handleDragLeave(): void {
    setIsDragging(false)
  }

  function handleDrop(event: React.DragEvent<HTMLDivElement>): void {
    event.preventDefault()
    setIsDragging(false)
    handleFiles(event.dataTransfer.files)
  }

  function handleUpload(): void {
    if (files.length === 0) return

    setIsUploading(true)

    setTimeout(() => {
      setIsUploading(false)
    }, 1500)
  }

  return (
    <main className="upload-page">
      <section className="upload-container">
        <div className="upload-header">
          <h1>Nova Escrita</h1>
          <p>
            Envie seus arquivos de áudio para começar uma nova transcrição.
          </p>
        </div>

        <div
          className={`upload-dropzone ${isDragging ? 'upload-dropzone-active' : ''}`}
          onDragOver={handleDragOver}
          onDragLeave={handleDragLeave}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
        >
          <input
            ref={inputRef}
            type="file"
            accept=".mp3,.wav,audio/mpeg,audio/wav"
            multiple
            hidden
            onChange={(event) => handleFiles(event.target.files)}
          />

          <h2>Arraste seus arquivos aqui</h2>
          <p>ou clique para selecionar</p>

          <span>MP3 ou WAV</span>
        </div>

        {files.length > 0 && (
          <div className="upload-files">
            <h2>Arquivos selecionados</h2>

            <div className="upload-files-list">
              {files.map((file, index) => (
                <div className="upload-file-item" key={`${file.name}-${index}`}>
                  <div>
                    <strong>{file.name}</strong>
                    <span>{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                  </div>

                  <button
                    type="button"
                    className="upload-remove-button"
                    onClick={() => handleRemoveFile(index)}
                  >
                    Remover
                  </button>
                </div>
              ))}
            </div>
          </div>
        )}

        <button
          type="button"
          className="btn btn-primary btn-full upload-submit"
          disabled={files.length === 0 || isUploading}
          onClick={handleUpload}
        >
          {isUploading ? (
            <>
              <span className="spinner" />
              Enviando...
            </>
          ) : (
            'Enviar arquivos'
          )}
        </button>
      </section>
    </main>
  )
}

export default UploadPage
