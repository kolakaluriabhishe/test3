'use client'

import React, { useMemo, useRef, useState } from 'react'
import { createClient } from '@/lib/supabase/client'
import {
  Download,
  ExternalLink,
  File,
  FileText,
  FolderLock,
  Image as ImageIcon,
  Loader2,
  Search,
  Trash2,
  UploadCloud,
} from 'lucide-react'

export interface UserFileRecord {
  id: string
  owner_id: string
  owner_role: 'doctor' | 'user'
  file_name: string
  storage_path: string
  mime_type: string | null
  file_size: number
  category: string
  notes: string | null
  created_at: string
}

const DOCTOR_CATEGORIES = [
  'Clinical Document',
  'Prescription Template',
  'Medical Research',
  'Department Schedule',
  'Other',
]

const PATIENT_CATEGORIES = [
  'Lab Report',
  'Prescription',
  'Scan / X-Ray',
  'Insurance / ID',
  'Other',
]

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(
    Math.floor(Math.log(bytes) / Math.log(1024)),
    units.length - 1
  )
  return `${(bytes / Math.pow(1024, idx)).toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}

export default function FileVaultClient({
  userId,
  role,
  initialFiles,
}: {
  userId: string
  role: 'doctor' | 'user'
  initialFiles: UserFileRecord[]
}) {
  const isDoctor = role === 'doctor'
  const categories = isDoctor ? DOCTOR_CATEGORIES : PATIENT_CATEGORIES

  const [files, setFiles] = useState<UserFileRecord[]>(initialFiles)
  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [category, setCategory] = useState<string>(categories[0])
  const [notes, setNotes] = useState('')
  const [uploading, setUploading] = useState(false)
  const [busyId, setBusyId] = useState<string | null>(null)
  const [searchQuery, setSearchQuery] = useState('')
  const [filterCategory, setFilterCategory] = useState<string>('All')
  const [statusMessage, setStatusMessage] = useState<{
    ok: boolean
    text: string
  } | null>(null)

  const fileInputRef = useRef<HTMLInputElement | null>(null)

  const filteredFiles = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    return files.filter((f) => {
      const matchesCat =
        filterCategory === 'All' || f.category === filterCategory
      const matchesQuery =
        !q ||
        f.file_name.toLowerCase().includes(q) ||
        (f.notes || '').toLowerCase().includes(q) ||
        f.category.toLowerCase().includes(q)
      return matchesCat && matchesQuery
    })
  }, [files, searchQuery, filterCategory])

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFile || uploading) return

    if (selectedFile.size > 20 * 1024 * 1024) {
      setStatusMessage({
        ok: false,
        text: 'File exceeds the 20 MB per-file limit.',
      })
      return
    }

    setUploading(true)
    setStatusMessage(null)

    try {
      const supabase = createClient()
      const cleanName = selectedFile.name.replace(/[^a-zA-Z0-9._-]/g, '_')
      const uniqueKey = `${crypto.randomUUID()}-${cleanName}`
      const storagePath = `${userId}/${uniqueKey}`

      const { error: uploadError } = await supabase.storage
        .from('user-files')
        .upload(storagePath, selectedFile, {
          cacheControl: '3600',
          upsert: false,
          contentType: selectedFile.type || 'application/octet-stream',
        })

      if (uploadError) {
        throw new Error(uploadError.message)
      }

      const { data: insertedRow, error: dbError } = await supabase
        .from('user_files')
        .insert({
          owner_id: userId,
          owner_role: role,
          file_name: selectedFile.name,
          storage_path: storagePath,
          mime_type: selectedFile.type || 'application/octet-stream',
          file_size: selectedFile.size,
          category,
          notes: notes.trim() || null,
        })
        .select('*')
        .single()

      if (dbError) {
        // Roll back storage upload if metadata insert fails
        await supabase.storage.from('user-files').remove([storagePath])
        throw new Error(dbError.message)
      }

      if (insertedRow) {
        setFiles((prev) => [insertedRow as UserFileRecord, ...prev])
      }

      setSelectedFile(null)
      setNotes('')
      if (fileInputRef.current) fileInputRef.current.value = ''
      setStatusMessage({
        ok: true,
        text: `"${selectedFile.name}" uploaded securely to your private vault.`,
      })
    } catch (err) {
      setStatusMessage({
        ok: false,
        text:
          err instanceof Error ? err.message : 'Failed to upload file.',
      })
    } finally {
      setUploading(false)
    }
  }

  const handleOpenOrDownload = async (
    file: UserFileRecord,
    downloadMode: boolean
  ) => {
    setBusyId(file.id)
    setStatusMessage(null)

    try {
      const supabase = createClient()
      const { data, error } = await supabase.storage
        .from('user-files')
        .createSignedUrl(file.storage_path, 60, {
          download: downloadMode ? file.file_name : false,
        })

      if (error || !data?.signedUrl) {
        throw new Error(error?.message || 'Unable to generate secure file link.')
      }

      if (downloadMode) {
        const a = document.createElement('a')
        a.href = data.signedUrl
        a.download = file.file_name
        document.body.appendChild(a)
        a.click()
        a.remove()
      } else {
        window.open(data.signedUrl, '_blank', 'noopener,noreferrer')
      }
    } catch (err) {
      setStatusMessage({
        ok: false,
        text:
          err instanceof Error ? err.message : 'Could not access file.',
      })
    } finally {
      setBusyId(null)
    }
  }

  const handleDelete = async (file: UserFileRecord) => {
    setBusyId(file.id)
    setStatusMessage(null)

    try {
      const supabase = createClient()
      const { error: storageError } = await supabase.storage
        .from('user-files')
        .remove([file.storage_path])

      if (storageError) {
        throw new Error(storageError.message)
      }

      const { error: dbError } = await supabase
        .from('user_files')
        .delete()
        .eq('id', file.id)
        .eq('owner_id', userId)

      if (dbError) {
        throw new Error(dbError.message)
      }

      setFiles((prev) => prev.filter((item) => item.id !== file.id))
      setStatusMessage({
        ok: true,
        text: `"${file.file_name}" permanently deleted.`,
      })
    } catch (err) {
      setStatusMessage({
        ok: false,
        text:
          err instanceof Error ? err.message : 'Failed to delete file.',
      })
    } finally {
      setBusyId(null)
    }
  }

  const renderFileIcon = (mime: string | null) => {
    if (mime?.startsWith('image/')) {
      return <ImageIcon className="h-5 w-5 text-purple-600" />
    }
    if (mime?.includes('pdf') || mime?.includes('text')) {
      return <FileText className="h-5 w-5 text-blue-600" />
    }
    return <File className="h-5 w-5 text-slate-600" />
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
      {/* Left Column: Private File Upload Form */}
      <div className="bg-white rounded-3xl border border-slate-200 p-6 shadow-sm space-y-5 h-fit">
        <div className="border-b border-slate-100 pb-4">
          <h2 className="text-lg font-bold text-slate-900 flex items-center space-x-2">
            <UploadCloud
              className={`h-5 w-5 ${
                isDoctor ? 'text-blue-600' : 'text-emerald-600'
              }`}
            />
            <span>Upload New File</span>
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {isDoctor
              ? 'Store private clinical references, drafts, or schedules (max 20 MB).'
              : 'Upload lab reports, prescriptions, scans, or IDs safely (max 20 MB).'}
          </p>
        </div>

        {statusMessage && (
          <div
            className={`p-3 rounded-xl text-xs font-medium border ${
              statusMessage.ok
                ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
                : 'bg-red-50 border-red-200 text-red-700'
            }`}
          >
            {statusMessage.text}
          </div>
        )}

        <form onSubmit={handleUpload} className="space-y-4">
          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1.5">
              Choose File *
            </label>
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-slate-300 hover:border-blue-400 rounded-2xl p-5 cursor-pointer bg-slate-50/70 hover:bg-blue-50/30 transition text-center">
              <UploadCloud className="h-7 w-7 text-slate-400 mb-2" />
              <span className="text-xs font-semibold text-slate-700">
                {selectedFile
                  ? selectedFile.name
                  : 'Click to select PDF, image, or document'}
              </span>
              {selectedFile && (
                <span className="text-[11px] text-slate-500 mt-1">
                  {formatBytes(selectedFile.size)}
                </span>
              )}
              <input
                ref={fileInputRef}
                type="file"
                required
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Category
            </label>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl border border-slate-300 bg-white text-sm text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-semibold text-slate-700 uppercase mb-1">
              Optional Note
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={
                isDoctor
                  ? 'e.g. Cardiology triage reference...'
                  : 'e.g. Blood panel from Dec 2026...'
              }
              className="w-full px-3 py-2 rounded-xl border border-slate-300 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <button
            type="submit"
            disabled={uploading || !selectedFile}
            className={`w-full py-3 rounded-xl text-white font-bold text-sm shadow transition flex items-center justify-center space-x-2 disabled:opacity-50 ${
              isDoctor
                ? 'bg-blue-600 hover:bg-blue-700'
                : 'bg-emerald-600 hover:bg-emerald-700'
            }`}
          >
            {uploading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Encrypting & Uploading...</span>
              </>
            ) : (
              <>
                <UploadCloud className="h-4 w-4" />
                <span>Save to My Private Vault</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Right Column (2 cols): User's Own Files List */}
      <div className="lg:col-span-2 space-y-5">
        <div className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
          <div className="relative flex-1">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search your files by name, category, or note..."
              className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs text-slate-800 outline-none focus:ring-2 focus:ring-blue-500"
            />
          </div>

          <div className="flex items-center space-x-2">
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="px-3 py-2 rounded-xl border border-slate-200 bg-slate-50 text-xs font-semibold text-slate-700 outline-none"
            >
              <option value="All">All Categories</option>
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>

            <span className="bg-slate-100 text-slate-700 text-xs font-bold px-3 py-2 rounded-xl shrink-0">
              {filteredFiles.length} file{filteredFiles.length === 1 ? '' : 's'}
            </span>
          </div>
        </div>

        {filteredFiles.length === 0 ? (
          <div className="bg-white rounded-3xl border border-dashed border-slate-300 py-14 px-6 text-center space-y-2">
            <FolderLock className="h-10 w-10 text-slate-400 mx-auto" />
            <h3 className="font-bold text-slate-800 text-sm">
              {files.length === 0
                ? 'Your private file vault is empty'
                : 'No files match your search'}
            </h3>
            <p className="text-xs text-slate-500">
              {files.length === 0
                ? 'Upload your first document on the left. Only your account can view or download your files.'
                : 'Try clearing your search or category filter.'}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredFiles.map((file) => {
              const isBusy = busyId === file.id
              return (
                <div
                  key={file.id}
                  className="bg-white rounded-2xl border border-slate-200 p-4 sm:p-5 shadow-sm hover:border-blue-300 transition flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start space-x-3.5 min-w-0">
                    <div className="p-3 rounded-xl bg-slate-100 shrink-0">
                      {renderFileIcon(file.mime_type)}
                    </div>
                    <div className="min-w-0">
                      <h3 className="font-bold text-slate-900 text-sm truncate">
                        {file.file_name}
                      </h3>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-500">
                        <span
                          className={`px-2 py-0.5 rounded-full font-semibold ${
                            isDoctor
                              ? 'bg-blue-50 text-blue-700'
                              : 'bg-emerald-50 text-emerald-700'
                          }`}
                        >
                          {file.category}
                        </span>
                        <span>{formatBytes(file.file_size)}</span>
                        <span>•</span>
                        <span>
                          {new Date(file.created_at).toLocaleDateString()}
                        </span>
                      </div>
                      {file.notes && (
                        <p className="text-xs text-slate-600 mt-1.5">
                          {file.notes}
                        </p>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenOrDownload(file, false)}
                      className="px-3 py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-semibold flex items-center space-x-1 transition disabled:opacity-50"
                      title="Open secure preview"
                    >
                      <ExternalLink className="h-3.5 w-3.5" />
                      <span>View</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleOpenOrDownload(file, true)}
                      className={`px-3 py-2 rounded-xl text-white text-xs font-semibold flex items-center space-x-1 transition disabled:opacity-50 ${
                        isDoctor
                          ? 'bg-blue-600 hover:bg-blue-700'
                          : 'bg-emerald-600 hover:bg-emerald-700'
                      }`}
                      title="Download file"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Download</span>
                    </button>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleDelete(file)}
                      className="p-2 rounded-xl bg-red-50 hover:bg-red-100 text-red-600 transition disabled:opacity-50"
                      title="Delete file permanently"
                      aria-label={`Delete ${file.file_name}`}
                    >
                      {isBusy ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <Trash2 className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}
