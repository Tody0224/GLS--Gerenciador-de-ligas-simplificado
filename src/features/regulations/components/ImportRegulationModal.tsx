import React, { useRef, useState } from 'react';
import { X, Upload, FileJson, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  parseImportedRegulationsJson,
  PortableRegulationInput,
} from '../../../domain/serializers/regulationSerializer';
import { getVersionLabel } from '../../../domain/constants/versionGroups';
import { getRuleTypeLabel } from '../../../domain/validators/regulationValidator';
import { useEscapeKey } from '../../../hooks/useEscapeKey';

interface ImportRegulationModalProps {
  isOpen: boolean;
  onClose: () => void;
  onImport: (regulations: PortableRegulationInput[]) => void;
}

export const ImportRegulationModal: React.FC<ImportRegulationModalProps> = ({
  isOpen,
  onClose,
  onImport,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rawJson, setRawJson] = useState('');
  const [fileName, setFileName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [previewList, setPreviewList] = useState<PortableRegulationInput[]>([]);
  const [isDragging, setIsDragging] = useState(false);
  useEscapeKey(isOpen, onClose);

  if (!isOpen) return null;

  const handleValidateText = (text: string) => {
    setRawJson(text);
    if (!text.trim()) {
      setError(null);
      setPreviewList([]);
      return;
    }

    const result = parseImportedRegulationsJson(text);
    if (result.success) {
      setError(null);
      setPreviewList(result.regulations);
    } else {
      setError(result.error);
      setPreviewList([]);
    }
  };

  const loadJsonFile = async (file: File) => {
    setFileName(file.name);
    try {
      const content = await file.text();
      handleValidateText(content);
    } catch {
      setError('Não foi possível ler o arquivo selecionado.');
      setPreviewList([]);
    }
  };

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    await loadJsonFile(file);
  };

  const handleDrop = async (e: React.DragEvent<HTMLButtonElement>) => {
    e.preventDefault();
    setIsDragging(false);
    const file = e.dataTransfer.files?.[0];
    if (!file) return;
    await loadJsonFile(file);
  };

  const handleConfirmImport = () => {
    if (previewList.length === 0) return;
    onImport(previewList);
    handleResetAndClose();
  };

  const handleResetAndClose = () => {
    setRawJson('');
    setFileName(null);
    setError(null);
    setPreviewList([]);
    setIsDragging(false);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleResetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-regulation-title"
    >
      <div
        className="w-full max-w-xl h-[88vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-5 h-5 text-indigo-400" />
            <h3 id="import-regulation-title" className="text-lg font-bold text-white">
              Importar Regulação
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 p-6 space-y-4 overflow-y-auto">
          {/* Upload / Drag & Drop de arquivo .json */}
          <div>
            <input
              ref={fileInputRef}
              type="file"
              accept=".json,application/json"
              onChange={handleFileChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              onDragOver={(e) => {
                e.preventDefault();
                setIsDragging(true);
              }}
              onDragLeave={() => setIsDragging(false)}
              onDrop={handleDrop}
              className={`w-full py-4 px-4 rounded-xl border-2 border-dashed transition-colors flex flex-col items-center justify-center gap-1.5 text-center ${
                isDragging
                  ? 'border-indigo-400 bg-indigo-950/30'
                  : 'border-slate-700 hover:border-indigo-500 bg-slate-950/60 hover:bg-slate-950'
              }`}
            >
              <Upload className="w-6 h-6 text-indigo-400" />
              <span className="text-sm font-medium text-white">
                {fileName
                  ? `Arquivo: ${fileName}`
                  : 'Clique ou arraste um arquivo .json aqui'}
              </span>
              <span className="text-xs text-slate-400">
                Suporta arquivos de regulação única ou pacotes exportados
              </span>
            </button>
          </div>

          {/* Ou colar JSON diretamente */}
          <div className="space-y-1.5">
            <label
              htmlFor="regulation-json-textarea"
              className="block text-xs font-medium text-slate-300"
            >
              Ou cole o código JSON da regulação abaixo:
            </label>
            <textarea
              id="regulation-json-textarea"
              rows={5}
              value={rawJson}
              onChange={(e) => handleValidateText(e.target.value)}
              placeholder='{"schema": "pokerules-regulation-v1", "regulations": [...]}'
              className="w-full rounded-xl bg-slate-950 border border-slate-800 focus:border-indigo-500 focus:outline-none p-3 text-xs font-mono text-slate-200 placeholder:text-slate-600"
            />
          </div>

          {/* Feedback de erro */}
          {error && (
            <div className="p-3 rounded-xl bg-rose-950/40 border border-rose-800/70 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {/* Pré-visualização validada */}
          {previewList.length > 0 && (
            <div className="p-3.5 rounded-xl bg-emerald-950/30 border border-emerald-800/60 space-y-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-300">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>
                  {previewList.length === 1
                    ? '1 regulação pronta para importar:'
                    : `${previewList.length} regulações prontas para importar:`}
                </span>
              </div>
              <ul className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                {previewList.map((reg, idx) => {
                  const count =
                    reg.ruleType === 'only_selected'
                      ? `${reg.allowedPokemonIds.length} permitidos`
                      : `${reg.bannedPokemonIds.length} banidos`;
                  return (
                    <li
                      key={idx}
                      className="text-xs bg-slate-900/90 border border-slate-800 rounded-lg px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-white truncate">{reg.name}</p>
                        <p className="text-[11px] text-slate-400">
                          {getRuleTypeLabel(reg.ruleType)}
                        </p>
                      </div>
                      <span className="text-slate-300 shrink-0 text-[11px]">
                        {getVersionLabel(reg.versionGroup)} • {reg.battleFormat.toUpperCase()} • {count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-slate-800 bg-slate-950/50 shrink-0">
          <button
            type="button"
            onClick={handleResetAndClose}
            className="px-4 py-2 rounded-lg text-sm font-medium text-slate-300 hover:text-white hover:bg-slate-800"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={previewList.length === 0}
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-500 disabled:opacity-40 disabled:cursor-not-allowed text-sm font-medium text-white transition-colors"
          >
            <Upload className="w-4 h-4" />
            <span>
              Importar {previewList.length > 1 ? `(${previewList.length})` : ''}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
