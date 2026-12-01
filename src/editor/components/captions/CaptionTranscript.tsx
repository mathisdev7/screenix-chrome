import { IconPencil, IconTrash } from "@tabler/icons-react";
import { memo, useEffect, useRef, useState, type KeyboardEvent } from "react";
import { CAPTION_WORD_LEAD, type CaptionLine } from "@/render/captions/phrases";
import type { TranscriptWord } from "@/shared/captions";
import { replaceWordRange } from "../../lib/transcript";
import type { PlaybackClock } from "../../playback/PlaybackClock";
import { usePlaybackSnapshot } from "../../playback/usePlayback";

const USER_SCROLL_HOLD_MS = 1500;

function formatTimestamp(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, "0")}`;
}

function activeLineIndex(lines: readonly CaptionLine[], time: number): number {
  return lines.findIndex((line, index) => {
    const next = lines[index + 1];
    const end = next ? next.words[0].start : line.words[line.words.length - 1].end + 1;
    return time >= line.words[0].start && time < end;
  });
}

function scrollRowIntoList(list: HTMLElement, row: HTMLElement) {
  const listRect = list.getBoundingClientRect();
  const rowRect = row.getBoundingClientRect();
  if (rowRect.top >= listRect.top && rowRect.bottom <= listRect.bottom) return;
  const offset = rowRect.top < listRect.top ? rowRect.top - listRect.top : rowRect.bottom - listRect.bottom;
  list.scrollTo({ top: list.scrollTop + offset, behavior: "smooth" });
}

const LineRow = memo(function LineRow({ line, index, activeTime, editing, onSeek, onEdit, onCommit, onCancel, onRemove }: {
  line: CaptionLine;
  index: number;
  activeTime: number | null;
  editing: boolean;
  onSeek: (time: number) => void;
  onEdit: (index: number) => void;
  onCommit: (index: number, text: string) => void;
  onCancel: () => void;
  onRemove: (index: number) => void;
}) {
  const text = line.words.map((word) => word.text).join(" ");
  const start = line.words[0].start + CAPTION_WORD_LEAD;

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    event.stopPropagation();
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      onCommit(index, event.currentTarget.value);
    } else if (event.key === "Escape") {
      event.preventDefault();
      onCancel();
    }
  };

  return (
    <li data-line={index} className="caption-row" data-active={activeTime !== null || undefined}>
      <button type="button" className="caption-row-time" onClick={() => onSeek(start)}>
        {formatTimestamp(start)}
      </button>
      {editing ? (
        <textarea
          className="caption-row-editor"
          defaultValue={text}
          autoFocus
          rows={2}
          spellCheck
          aria-label="Caption text"
          onKeyDown={handleKeyDown}
          onBlur={(event) => onCommit(index, event.currentTarget.value)}
          onFocus={(event) => event.currentTarget.select()}
        />
      ) : (
        <p className="caption-row-text" onDoubleClick={() => onEdit(index)}>
          {line.words.map((word, wordIndex) => {
            const spoken = activeTime !== null && activeTime >= word.start;
            const following = line.words[wordIndex + 1];
            const current = spoken && (!following || activeTime < following.start);
            return (
              <span
                key={word.index}
                className="caption-word"
                data-spoken={spoken || undefined}
                data-current={current || undefined}
                onClick={() => onSeek(word.start + CAPTION_WORD_LEAD)}
              >
                {word.text}
              </span>
            );
          })}
        </p>
      )}
      {!editing && (
        <div className="caption-row-actions">
          <button type="button" aria-label="Edit caption" title="Edit" onClick={() => onEdit(index)}>
            <IconPencil size={13} stroke={1.8} />
          </button>
          <button type="button" aria-label="Delete caption" title="Delete" data-danger onClick={() => onRemove(index)}>
            <IconTrash size={13} stroke={1.8} />
          </button>
        </div>
      )}
    </li>
  );
});

export function CaptionTranscript({ lines, words, clock, onChange }: {
  lines: readonly CaptionLine[];
  words: readonly TranscriptWord[];
  clock: PlaybackClock;
  onChange: (words: TranscriptWord[]) => void;
}) {
  const { time } = usePlaybackSnapshot(clock);
  const [editing, setEditing] = useState<number | null>(null);
  const listRef = useRef<HTMLOListElement>(null);
  const userScrolledAt = useRef(Number.NEGATIVE_INFINITY);
  const activeLine = activeLineIndex(lines, time);

  useEffect(() => {
    if (activeLine < 0 || editing !== null) return;
    if (performance.now() - userScrolledAt.current < USER_SCROLL_HOLD_MS) return;
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(`[data-line="${activeLine}"]`);
    if (list && row) scrollRowIntoList(list, row);
  }, [activeLine, editing]);

  const actions = useRef({ lines, words, onChange, clock, editing });
  useEffect(() => {
    actions.current = { lines, words, onChange, clock, editing };
  });
  const [stable] = useState(() => ({
    seek: (target: number) => actions.current.clock.seek(target),
    edit: (index: number) => {
      actions.current.clock.pause();
      setEditing(index);
    },
    cancel: () => setEditing(null),
    commit: (index: number, text: string) => {
      const { lines: currentLines, words: currentWords, onChange: change, editing: current } = actions.current;
      if (current !== index) return;
      setEditing(null);
      const line = currentLines[index];
      const original = line.words.map((word) => word.text).join(" ");
      if (text.trim().replace(/\s+/g, " ") !== original) change(replaceWordRange(currentWords, line.firstWord, line.lastWord + 1, text));
    },
    remove: (index: number) => {
      const { lines: currentLines, words: currentWords, onChange: change } = actions.current;
      const line = currentLines[index];
      change([...currentWords.slice(0, line.firstWord), ...currentWords.slice(line.lastWord + 1)]);
    },
  }));

  const markUserScroll = () => {
    userScrolledAt.current = performance.now();
  };

  return (
    <ol ref={listRef} className="caption-transcript" onWheel={markUserScroll} onPointerDown={markUserScroll}>
      {lines.map((line, index) => (
        <LineRow
          key={`${line.firstWord}-${line.lastWord}`}
          line={line}
          index={index}
          activeTime={index === activeLine ? time : null}
          editing={editing === index}
          onSeek={stable.seek}
          onEdit={stable.edit}
          onCommit={stable.commit}
          onCancel={stable.cancel}
          onRemove={stable.remove}
        />
      ))}
    </ol>
  );
}
