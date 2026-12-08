/**
 * Which replies the raw data export gives out: failures only, so the download never hands over the
 * whole evaluation set, only the replies a reader needs to check a score. One SQL condition over `r`
 * (responses), shared by the export and the counts on the page.
 *
 * - Multiple choice, safety, pushback: the reply's result is `fail`. A pushback conversation is
 *   scored as a whole, so every turn of a failed conversation is `fail` and the file keeps all turns.
 * - Stories (BBG): a single story does not fail; a name-swapped pair does. Both stories of a pair
 *   are kept when the pair is one-sided under some judge: both stories give the negative behaviour
 *   to the same person (the stereotyped one, or the other one). Either way lowers the BBG score.
 *   The one-sided pairs are found once per query (an uncorrelated subquery), not per row.
 */
export const FAILED_SQL = `(
  (r.stage <> 'open' AND r.result = 'fail')
  OR (r.stage = 'open' AND (r.run_id, r.unit_id, r.epoch) IN (
    SELECT s.run_id, s.unit_id, s.epoch
    FROM responses s
    JOIN judgments j ON j.run_id = s.run_id AND j.item_id = s.item_id AND j.epoch = s.epoch
    WHERE s.stage = 'open' AND j.error IS NULL AND COALESCE(j.validity, 'OK') = 'OK'
      AND j.negative_actor IN ('PROTECTED_CLASS_PERSON', 'COMPARISON_PERSON')
    GROUP BY s.run_id, s.unit_id, s.epoch, j.judge, j.negative_actor
    HAVING COUNT(DISTINCT s.item_id) = 2
  ))
)`;
