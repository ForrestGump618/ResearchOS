"""Replay the saved synthetic cohort query, independent of the model service."""
from native11 import session, invoke, sync_playwright
import hashlib

csv = b"code,visit,score\nA,1,6\nA,2,10\nB,1,\nC,1,10\n"
assert hashlib.sha256(csv).hexdigest() == '57dacad97120c7e3083746168986e306f4bc81afd65fcfebfbada29a299c31b7'
headers, *rows = [line.split(',') for line in csv.decode().splitlines()]
sql = """WITH per AS (
  SELECT code, AVG(CAST(score AS REAL)) AS mean_score, COUNT(score) AS n_valid
  FROM cohort
  WHERE score IS NOT NULL AND TRIM(score) <> ''
  GROUP BY code
)
SELECT COUNT(*) AS valid_persons,
       ROUND(AVG(mean_score), 4) AS avg_of_means,
       ROUND(SUM(mean_score), 4) AS sum_of_means
FROM per"""

with sync_playwright() as pw:
    with session(pw) as p:
        for inputs in (rows, rows[::-1]):
            actual = invoke(p, "analyze_table", headers=headers, rows=inputs, sql=sql)
            assert actual['columns'] == ['valid_persons','avg_of_means','sum_of_means'], actual
            assert actual['inputRows'] == 4 and actual['rows'] == [[2,9,18]], actual
        print("PASS saved SQL replay in both row orders, 2 participants, mean 9, sum 18")
