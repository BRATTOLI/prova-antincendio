import { useRef, useState } from "react";
import { confirmDelete } from "@/lib/confirmDelete";
import { Camera, Trash2, Loader2 } from "lucide-react";
import { api, type InterventoFoto } from "@/lib/api";
import { compressImageToBase64 } from "@/lib/imageCompress";
import { Button } from "@/components/ui/button";
import { useToast } from "@/hooks/use-toast";

interface Props {
  interventoId: number;
  foto: InterventoFoto[];
  onChange: (foto: InterventoFoto[]) => void;
}

export default function FotoAnomalie({ interventoId, foto, onChange }: Props) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState({ done: 0, total: 0 });
  const { toast } = useToast();

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    const arr = Array.from(files).filter(f => f.type.startsWith("image/"));
    if (arr.length === 0) return;

    setUploading(true);
    setProgress({ done: 0, total: arr.length });
    const added: InterventoFoto[] = [];
    try {
      for (let i = 0; i < arr.length; i++) {
        try {
          const base64 = await compressImageToBase64(arr[i], 1280, 0.7);
          const created = await api.foto.create(interventoId, base64, "");
          added.push(created);
        } catch (err) {
          toast({
            title: `Errore foto ${arr[i].name}`,
            description: (err as Error).message,
            variant: "destructive",
          });
        }
        setProgress({ done: i + 1, total: arr.length });
      }
      if (added.length > 0) onChange([...foto, ...added]);
    } finally {
      setUploading(false);
      setProgress({ done: 0, total: 0 });
      if (inputRef.current) inputRef.current.value = "";
    }
  }

  async function handleDelete(id: number) {
    if (!confirmDelete("Eliminare questa foto dall'anomalia?")) return;
    try {
      await api.foto.delete(id);
      onChange(foto.filter(f => f.id !== id));
    } catch (err) {
      toast({ title: "Errore eliminazione", description: (err as Error).message, variant: "destructive" });
    }
  }

  return (
    <div className="space-y-2">
      <div className="flex items-center gap-2 flex-wrap">
        <input
          ref={inputRef}
          type="file"
          accept="image/*"
          capture="environment"
          multiple
          className="hidden"
          onChange={(e) => handleFiles(e.target.files)}
          data-testid={`input-foto-${interventoId}`}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          onClick={() => inputRef.current?.click()}
          disabled={uploading}
          data-testid={`button-foto-add-${interventoId}`}
        >
          {uploading
            ? <><Loader2 className="w-3.5 h-3.5 mr-1.5 animate-spin" />Caricamento {progress.done}/{progress.total}</>
            : <><Camera className="w-3.5 h-3.5 mr-1.5" />Allega foto / scatta</>}
        </Button>
        {foto.length > 0 && (
          <span className="text-xs text-muted-foreground">{foto.length} foto allegate</span>
        )}
      </div>

      {foto.length > 0 && (
        <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-2">
          {foto.map(f => (
            <div key={f.id} className="relative group rounded-md overflow-hidden border border-border bg-muted aspect-square">
              <a href={f.base64} target="_blank" rel="noopener noreferrer">
                <img src={f.base64} alt={`Foto ${f.id}`} className="w-full h-full object-cover" />
              </a>
              <button
                type="button"
                onClick={() => handleDelete(f.id)}
                className="absolute top-1 right-1 p-1 rounded bg-destructive/90 text-destructive-foreground opacity-0 group-hover:opacity-100 transition-opacity"
                aria-label="Elimina foto"
                data-testid={`button-foto-del-${f.id}`}
              >
                <Trash2 className="w-3 h-3" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
