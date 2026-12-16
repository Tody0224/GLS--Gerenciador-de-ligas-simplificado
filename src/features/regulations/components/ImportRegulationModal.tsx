import React, { useRef, useState } from 'react';
import { X, Upload, FileJson, CheckCircle2, AlertCircle } from 'lucide-react';
import {
  parseImportedRegulationsJson,
  PortableRegulationInput,
} from '../../../domain/serializers/regulationSerializer';
import { getVersionLabel } from '../../../domain/constants/versionGroups';
import { getRuleTypeLabel } from '../../../domain/validators/regulationValidator';
import { useEscapeKey } from '../../../hooks/useEscapeKey';
import { GlsCornerTicks } from '../../../components/gls';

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
      className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={handleResetAndClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="import-regulation-title"
    >
      <div
        className="relative w-full max-w-xl h-[88vh] rounded-sm bg-[#11151B] border border-[#28313C] shadow-2xl overflow-hidden flex flex-col"
        onClick={(e) => e.stopPropagation()}
      >
        <GlsCornerTicks active />
        <div className="h-[2px] w-full gls-rainbow-line opacity-80 shrink-0" />
        <div className="flex items-center justify-between px-6 py-4 border-b border-[#28313C] shrink-0">
          <div className="flex items-center gap-2.5">
            <FileJson className="w-5 h-5 text-[#38C8E8]" />
            <h3 id="import-regulation-title" className="font-display text-lg font-bold text-[#F0F2F5]">
              Importar Regulação
            </h3>
          </div>
          <button
            type="button"
            onClick={handleResetAndClose}
            aria-label="Fechar modal"
            className="p-1.5 rounded-sm text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 p-6 space-y-4 overflow-y-auto">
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
              className={`w-full py-4 px-4 rounded-sm border border-dashed transition-colors flex flex-col items-center justify-center gap-1.5 text-center ${
                isDragging
                  ? 'border-[#38C8E8] bg-[#1A2029]'
                  : 'border-[#28313C] hover:border-[#38C8E8]/70 bg-[#080A0E]'
              }`}
            >
              <Upload className="w-6 h-6 text-[#38C8E8]" />
              <span className="text-sm font-medium text-[#F0F2F5]">
                {fileName
                  ? `Arquivo: ${fileName}`
                  : 'Clique ou arraste um arquivo .json aqui'}
              </span>
              <span className="text-xs text-[#8793A1]">
                Suporta arquivos de regulação única ou pacotes exportados
              </span>
            </button>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor="regulation-json-textarea"
              className="block font-mono text-[11px] uppercase tracking-wider font-medium text-[#8793A1]"
            >
              Ou cole o código JSON da regulação abaixo:
            </label>
            <textarea
              id="regulation-json-textarea"
              rows={5}
              value={rawJson}
              onChange={(e) => handleValidateText(e.target.value)}
              placeholder='{"schema": "pokerules-regulation-v1", "regulations": [...]}'
              className="w-full rounded-sm bg-[#080A0E] border border-[#28313C] focus:border-[#38C8E8] focus:outline-none p-3 text-xs font-mono text-[#F0F2F5] placeholder:text-[#8793A1]/50"
            />
          </div>

          {error && (
            <div className="p-3 rounded-sm bg-rose-950/40 border border-rose-800/70 flex items-start gap-2.5 text-xs text-rose-200">
              <AlertCircle className="w-4 h-4 text-rose-400 shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}

          {previewList.length > 0 && (
            <div className="p-3.5 rounded-sm bg-emerald-950/30 border border-emerald-800/60 space-y-2">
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
                      className="text-xs bg-[#080A0E] border border-[#28313C] rounded-sm px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-[#F0F2F5] truncate">{reg.name}</p>
                        <p className="text-[11px] text-[#8793A1]">
                          {getRuleTypeLabel(reg.ruleType)}
                        </p>
                      </div>
                      <span className="font-mono text-[#F0F2F5] shrink-0 text-[11px]">
                        {getVersionLabel(reg.versionGroup)} • {reg.battleFormat.toUpperCase()} • {count}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-3 px-6 py-4 border-t border-[#28313C] bg-[#080A0E]/60 shrink-0">
          <button
            type="button"
            onClick={handleResetAndClose}
            className="px-4 py-2 rounded-sm text-sm font-medium text-[#8793A1] hover:text-[#F0F2F5] hover:bg-[#1A2029]"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={previewList.length === 0}
            onClick={handleConfirmImport}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#38C8E8] hover:bg-[#5cd4ef] disabled:opacity-40 disabled:cursor-not-allowed text-sm font-semibold text-[#080A0E] transition-colors"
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
