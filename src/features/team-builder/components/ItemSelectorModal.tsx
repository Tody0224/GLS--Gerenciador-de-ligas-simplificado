import React, { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { X, Search, Backpack } from 'lucide-react';
import {
  fetchHoldableItemsIndex,
  fetchItemDetail,
  getItemSpriteUrl,
} from '../../../services/pokeapi/endpoints';

interface ItemSelectorModalProps {
  isOpen: boolean;
  currentItem: string | null;
  onClose: () => void;
  onSelectItem: (itemName: string | null) => void;
}

export const ItemSelectorModal: React.FC<ItemSelectorModalProps> = ({
  isOpen,
  currentItem,
  onClose,
  onSelectItem,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [previewItemName, setPreviewItemName] = useState<string | null>(null);
  const [visibleLimit, setVisibleLimit] = useState(40);

  useEffect(() => {
    if (isOpen) {
      setSearchTerm('');
      setPreviewItemName(currentItem);
      setVisibleLimit(40);
    }
  }, [isOpen, currentItem]);

  const { data: holdableItems = [], isLoading } = useQuery({
    queryKey: ['holdable-items-index'],
    queryFn: fetchHoldableItemsIndex,
    enabled: isOpen,
  });

  const { data: previewDetail, isLoading: isLoadingPreview } = useQuery({
    queryKey: ['item-detail', previewItemName],
    queryFn: () => fetchItemDetail(previewItemName!),
    enabled: isOpen && Boolean(previewItemName),
  });

  const filteredItems = useMemo(() => {
    const query = searchTerm.trim().toLowerCase();
    if (!query) return holdableItems;
    return holdableItems.filter(
      (item) =>
        item.name.toLowerCase().includes(query) ||
        item.name.replace(/-/g, ' ').toLowerCase().includes(query)
    );
  }, [holdableItems, searchTerm]);

  if (!isOpen) return null;

  const displayedItems = filteredItems.slice(0, visibleLimit);

  return (
    <div
      className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-800 shrink-0">
          <div className="flex items-center gap-2.5">
            <Backpack className="w-5 h-5 text-indigo-400" />
            <div>
              <h3 className="text-base sm:text-lg font-bold text-white">
                Selecionar Item Segurado (Held Item)
              </h3>
              <p className="text-xs text-slate-400">
                Itens equipáveis obtidos diretamente da PokéAPI ({holdableItems.length} itens)
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 bg-slate-950/60 border-b border-slate-800 flex flex-col sm:flex-row gap-2.5 shrink-0">
          <div className="relative flex-1">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setVisibleLimit(40);
              }}
              placeholder="Pesquisar item (ex: leftovers, choice-scarf, focus-sash)..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-slate-900 border border-slate-700 text-xs text-white placeholder:text-slate-500 focus:outline-none focus:border-indigo-500"
            />
          </div>

          {currentItem && (
            <button
              type="button"
              onClick={() => {
                onSelectItem(null);
                onClose();
              }}
              className="px-3.5 py-2 rounded-lg bg-rose-950/60 hover:bg-rose-900/70 border border-rose-800 text-xs font-medium text-rose-200"
            >
              Remover Item Atual
            </button>
          )}
        </div>

        {previewItemName && (
          <div className="px-5 py-3 bg-indigo-950/25 border-b border-slate-800 flex items-center gap-3 shrink-0">
            <img
              src={previewDetail?.spriteUrl ?? getItemSpriteUrl(previewItemName)}
              alt={previewItemName}
              className="w-9 h-9 object-contain bg-slate-900 rounded-lg p-1 border border-slate-800 shrink-0"
            />
            <div className="min-w-0 flex-1">
              <p className="text-xs font-bold text-indigo-200 capitalize">
                {previewItemName.replace(/-/g, ' ')}
              </p>
              <p className="text-xs text-slate-300 line-clamp-2">
                {isLoadingPreview
                  ? 'Carregando descrição do item...'
                  : previewDetail?.description}
              </p>
            </div>
          </div>
        )}

        <div className="flex-1 overflow-y-auto p-4">
          {isLoading ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Carregando catálogo de itens seguráveis...
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              Nenhum item encontrado com esse nome.
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {displayedItems.map((item) => {
                  const isSelected = currentItem === item.name;
                  return (
                    <button
                      key={item.name}
                      type="button"
                      onMouseEnter={() => setPreviewItemName(item.name)}
                      onClick={() => {
                        onSelectItem(item.name);
                        onClose();
                      }}
                      className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-left transition-all ${
                        isSelected
                          ? 'bg-indigo-600/20 border-indigo-500 text-white'
                          : 'bg-slate-950/80 border-slate-800 hover:border-indigo-500/60 text-slate-200'
                      }`}
                    >
                      <img
                        src={getItemSpriteUrl(item.name)}
                        alt={item.name}
                        loading="lazy"
                        className="w-7 h-7 object-contain shrink-0"
                      />
                      <span className="text-xs font-medium capitalize truncate">
                        {item.name.replace(/-/g, ' ')}
                      </span>
                    </button>
                  );
                })}
              </div>

              {displayedItems.length < filteredItems.length && (
                <div className="flex justify-center pt-4">
                  <button
                    type="button"
                    onClick={() => setVisibleLimit((prev) => prev + 40)}
                    className="px-4 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-medium text-white"
                  >
                    Carregar mais itens
                  </button>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
