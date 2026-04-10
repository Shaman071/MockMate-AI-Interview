import React, { useState, useRef } from 'react';
import api from '../utils/api';
import { UploadCloud, FileText, CheckCircle, XCircle } from 'lucide-react';

/**
 * ResumeUploader component:
 * - Renders a drag-and-drop zone for PDF files.
 * - Uploads to /api/upload/resume and calls onSuccess(userData) on completion.
 *
 * Props:
 *   onSuccess: (user) => void
 */
export default function ResumeUploader({ onSuccess }) {
  const [uploading, setUploading] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [status, setStatus] = useState(null); // 'success' | 'error' | null
  const [statusMsg, setStatusMsg] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const inputRef = useRef(null);

  const handleFile = (file) => {
    if (!file) return;
    if (file.type !== 'application/pdf') {
      setStatus('error');
      setStatusMsg('Please select a PDF file.');
      return;
    }
    setSelectedFile(file);
    setStatus(null);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setDragOver(false);
    handleFile(e.dataTransfer.files[0]);
  };

  const handleUpload = async () => {
    if (!selectedFile) return;
    setUploading(true);
    setStatus(null);

    const formData = new FormData();
    formData.append('resume', selectedFile);

    try {
      const { data } = await api.post('/upload/resume', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      setStatus('success');
      setStatusMsg(`Successfully extracted ${data.skills.length} skills!`);
      setSelectedFile(null);
      if (onSuccess) onSuccess(data.user);
    } catch (err) {
      setStatus('error');
      setStatusMsg(err.response?.data?.message || 'Upload failed. Please try again.');
    } finally {
      setUploading(false);
    }
  };

  return (
    <div className="mt-4 space-y-3">
      {/* Drop Zone */}
      <div
        onDrop={handleDrop}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onClick={() => inputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-6 text-center cursor-pointer transition-all duration-200 ${
          dragOver
            ? 'border-brand-400 bg-brand-500/10'
            : 'border-white/20 hover:border-white/40 bg-white/5'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".pdf"
          className="hidden"
          onChange={(e) => handleFile(e.target.files[0])}
        />
        {selectedFile ? (
          <div className="flex items-center justify-center gap-2 text-brand-300">
            <FileText className="w-6 h-6" />
            <span className="text-sm font-medium">{selectedFile.name}</span>
          </div>
        ) : (
          <>
            <UploadCloud className="w-10 h-10 text-gray-400 mx-auto mb-2" />
            <p className="text-gray-400 text-sm">
              Drag & drop your resume PDF or <span className="text-brand-400">click to browse</span>
            </p>
            <p className="text-gray-500 text-xs mt-1">Max 5 MB</p>
          </>
        )}
      </div>

      {/* Upload Button */}
      {selectedFile && (
        <button
          onClick={handleUpload}
          disabled={uploading}
          className="btn-primary w-full flex items-center justify-center gap-2"
        >
          {uploading ? (
            <>
              <span className="w-4 h-4 border-2 border-white border-t-transparent rounded-full animate-spin" />
              Uploading & Analyzing...
            </>
          ) : (
            <>
              <UploadCloud className="w-4 h-4" />
              Upload & Analyze Resume
            </>
          )}
        </button>
      )}

      {/* Status Message */}
      {status === 'success' && (
        <div className="flex items-center gap-2 bg-green-500/20 border border-green-500/30 rounded-xl p-3 text-green-300 text-sm">
          <CheckCircle className="w-4 h-4 flex-shrink-0" />
          {statusMsg}
        </div>
      )}
      {status === 'error' && (
        <div className="flex items-center gap-2 bg-red-500/20 border border-red-500/30 rounded-xl p-3 text-red-300 text-sm">
          <XCircle className="w-4 h-4 flex-shrink-0" />
          {statusMsg}
        </div>
      )}
    </div>
  );
}
