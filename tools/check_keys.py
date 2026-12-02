"""So đáp án trong file đề (q.json) với bảng đáp án chép độc lập (keys/camNN.json).

Dùng: python tools/check_keys.py <book> <test>   vd. python tools/check_keys.py 18 1
In các câu lệch; không in gì thêm nghĩa là khớp hết.
"""
import json
import re
import sys

book, test = sys.argv[1], sys.argv[2]
q = json.load(open(f"D:/ielts-data/work/c{book}t{test}.q.json", encoding="utf-8"))
keys = json.load(open(f"D:/ielts-data/work/keys/cam{book}.json", encoding="utf-8"))["tests"][str(test)]


def norm(s):
    s = re.sub(r"\s+", " ", s.lower().replace("’", "'").replace("£", ""))
    s = re.sub(r"\s+%", "%", s)
    return re.sub(r"\s+([,;.])", r"\1", s).strip(" .")


def split_top(s):
    """Tách theo '/' hoặc ' or ' chỉ khi nằm ngoài ngoặc: 'send (out/the) news / mail' → ['send (out/the) news', 'mail']."""
    parts, depth, cur, i = [], 0, "", 0
    while i < len(s):
        c = s[i]
        depth += c == "("
        depth -= c == ")"
        if depth == 0 and c == "/":
            parts.append(cur)
            cur = ""
        elif depth == 0 and s[i:i + 4].lower() == " or ":
            parts.append(cur)
            cur = ""
            i += 3
        else:
            cur += c
        i += 1
    return parts + [cur]


def variants(alt):
    """Mọi cách đọc của một đáp án có phần tuỳ chọn: 'send (out/the) newsletter(s)' →
    send newsletter, send newsletters, send out newsletter, …; ngoặc lồng nhau cũng được:
    '(travel(ling/ing)) (to) work' → work, to work, travel to work, travelling to work, …
    (ngoặc = có thể bỏ, '/' trong ngoặc = chọn một)."""

    def seq(s, i):  # đọc tới ')' hoặc '/' cùng cấp; trả (các cách đọc, vị trí dừng)
        out = [""]
        while i < len(s) and s[i] not in ")/":
            if s[i] == "(":
                opts, i = group(s, i + 1)
                out = [a + o for a in out for o in [""] + opts]
            else:
                j = i
                while j < len(s) and s[j] not in "()/":
                    j += 1
                out = [a + s[i:j] for a in out]
                i = j
        return out, i

    def group(s, i):  # sau '(' : các lựa chọn cách nhau '/', tới ')'
        opts = []
        while True:
            v, i = seq(s, i)
            opts += v
            if i >= len(s) or s[i] == ")":
                return opts, i + 1
            i += 1  # bỏ '/'

    return seq(alt, 0)[0]


def expand(printed):
    """'(the) ferry / boat' → {'ferry', 'the ferry', 'boat'}; 'B, E' → {'b', 'e'}"""
    out = set()
    for alt in split_top(printed):
        alt = alt.strip()
        if alt:
            out |= {norm(v) for v in variants(alt)}
    return {x for x in out if x}


bad = 0
total = 0
for sec in ("listening", "reading"):
    mine = {}
    for u in q[sec]:
        for g in u["groups"]:
            for x in g["questions"]:
                mine[x["n"]] = x["answer"]
    for k, printed in keys[sec].items():
        nums = [int(n) for n in re.findall(r"\d+", k)]
        if len(nums) > 1:  # cặp IN EITHER ORDER
            parts = [p.strip() for p in re.split(r"\s*[,&]\s*|\s+and\s+", printed) if p.strip()]
            letters = all(re.fullmatch(r"[A-Za-z]", p) for p in parts) and len(parts) > 1
            if not letters and len(parts) == 1:  # chữ cái viết liền "B E"
                parts = [p for p in parts[0].split() if p]
                letters = all(re.fullmatch(r"[A-Za-z]", p) for p in parts)
            for n in nums:
                total += 1
                got = {norm(a) for a in mine.get(n, [])}
                # chữ cái (Choose TWO): phải đúng bộ chữ; cụm từ (điền từ, thứ tự nào cũng được): câu nào cũng nhận đủ các cụm
                ok = got == {norm(p) for p in parts} if letters else all(expand(p) & got for p in parts)
                if not ok:
                    bad += 1
                    print(f"  ✗ {sec[0].upper()}{n}: đề có {sorted(got)} · sách in {printed!r}")
            continue
        n = nums[0]
        total += 1
        got = {norm(a) for a in mine.get(n, [])}
        want = expand(printed)
        # khớp nếu đáp án chính của sách nằm trong danh sách chấp nhận của đề
        if not got or not (want & got):
            bad += 1
            print(f"  ✗ {sec[0].upper()}{n}: đề có {sorted(got)} · sách in {printed!r}")
print(f"c{book}t{test}: {total - bad}/{total} câu khớp bảng đáp án")
