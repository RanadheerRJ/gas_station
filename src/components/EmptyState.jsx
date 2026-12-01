import { memo, useMemo } from "react";
import { Link } from "react-router-dom";
import { Emoji } from "./emoji.jsx";

/**
 * What a list says when there is nothing to show: one icon in a soft circle,
 * a headline, one line of body copy, and at most one action.
 *
 * The action is a real button (`onAction`) or a router Link (`actionTo`) —
 * never a decorative pill. Everything except the action is optional so the
 * same component covers "no shifts yet" (with a Start shift action) and a
 * bare "nothing recorded".
 *
 * The mark in the circle is either an SVG `icon` (from icons.jsx) or an
 * `emoji` name (from emoji.jsx) — the emoji pops in and then idles with a
 * slow bob, which is the one bit of life an empty screen can offer. Either
 * is aria-hidden: the headline already says in words what the picture says.
 *
 * Performance: memoized — empty states are often rendered while parent
 * fetches; memo avoids re-rendering when parent unrelated state changes.
 */
function EmptyState({
  icon: Icon,
  emoji,
  headline,
  body,
  actionLabel,
  onAction,
  actionTo,
  className = "",
  children,
  "data-testid": testId,
}) {
  const cls = useMemo(
    () => `empty-state${className ? ` ${className}` : ""}`,
    [className]
  );

  const mark = emoji ? (
    <span className="empty-state__icon empty-state__icon--emoji" aria-hidden="true">
      <Emoji name={emoji} animate="pop-float" />
    </span>
  ) : Icon ? (
    <span className="empty-state__icon" aria-hidden="true">
      <Icon size={26} />
    </span>
  ) : null;

  return (
    <div className={cls} data-testid={testId} role="status" aria-live="polite">
      {mark}
      {headline && <h3 className="empty-state__title">{headline}</h3>}
      {body && <p className="empty-state__body">{body}</p>}
      {children}
      {actionLabel && actionTo ? (
        <Link to={actionTo} className="empty-state__action">
          {actionLabel}
        </Link>
      ) : actionLabel && onAction ? (
        <button type="button" className="empty-state__action" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export default memo(EmptyState);
