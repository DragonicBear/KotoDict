import unittest
from ios.catalog import details, collaboration, shift_names, quest_labels

CARD = '''<dt>属性</dt><dd><img alt="火"></dd><dt>種族</dt><dd>神</dd>
<div class="skill-card card-sugo"><span class="skill-proper-name">技</span>'''


class CatalogTests(unittest.TestCase):
    def test_quest_labels(self):
        page = ('<input name="tx_quest[]" value="shiren-21" ><span class="term-name">熾練21階</span>'
                '<input name="tx_quest[]" value="shiren-21-sub"><span class="term-name">熾練21階サブ</span>'
                '<input name="other[]" value="skip"><span class="term-name">Other</span>')
        self.assertEqual(quest_labels(page), {'shiren-21':'熾練21階','shiren-21-sub':'熾練21階サブ'})

    def test_shift_and_event_metadata(self):
        self.assertEqual(shift_names('<div>モードシフト先：<a>夜・アイ</a></div>'), ['夜・アイ'])
        self.assertTrue(collaboration({'events':['jujutsu-kaisen']}))
        self.assertFalse(collaboration({'events':['anniversary']}))

    def test_conjunction_and_alternatives(self):
        row=details(CARD+'''<div class="condition-line">4文字以上</div>
        <div class="condition-line">2文字以上 <span class="cond-and"> </span> 8コンボ以上</div>
        <div class="skill-effect-line">敵に<img alt="火属性">攻撃</div>
        <div class="skill-card card-other"><div class="condition-line">unrelated</div>''')
        self.assertEqual(row['attribute'],'火')
        self.assertEqual(row['race'],'神')
        self.assertEqual(row['conditions'],['4文字以上','2文字以上 + 8コンボ以上'])
        self.assertEqual(row['effects'],['敵に火属性攻撃'])

    def test_shift_cards_do_not_invent_conditions(self):
        row=details(CARD+'''<li class="tab-btn is-active">通常</li><li class="tab-btn ">特殊</li>
        <div class="tab-panel is-active"><div class="skill-effect-line shift-effect">攻撃</div></div>
        <div class="tab-panel"><div class="skill-effect-line shift-effect">回復</div></div>''')
        self.assertEqual(row['effects'],['通常 · 攻撃','特殊 · 回復'])
        self.assertEqual(row['conditions'],[])

    def test_missing_skill_is_rejected(self):
        with self.assertRaises(ValueError):
            details('<div>4文字以上</div>')

    def test_ex_excludes_blessings_and_charge(self):
        from ios.catalog import ex_skills
        page=CARD+'''<div class="skill-card card-ex-blessing">EX祝福</div>
        <div class="skill-card card-ex"><div class="ex-accordion-container">
        <div class="skill-proper-name">Sample</div>
        <span class="ex-skill-name" style="font-weight:bold;">&lt;サーチ&gt;</span>
        <span class="ex-priority-text">(神種族優先)</span>
        <span class="ex-description">説明</span>
        <div class="ex-detail-text">詳細<br>次の行</div>
        <div class="skill-card card-charge"><div class="ex-detail-text">Charge</div>'''
        self.assertEqual(ex_skills(page),[dict(kind='サーチ',name='Sample',priority='(神種族優先)',effect='説明',details=['詳細 次の行'])])
        self.assertEqual(ex_skills(CARD),[])

    def test_all_leader_lines_and_charge_cost(self):
        from ios.catalog import deck_skills
        row=deck_skills('''<div class="skill-card card-charge">
        <div class="ex-header-line"><span>技</span> (必要チャージ: 50)</div>
        <div class='skill-effect-line'>手札の<img alt="木属性">に付与</div>
        <div class="skill-card card-leader"><div class="leader-effect-line">HP</div>
        <div class="leader-effect-line">ATK</div>
        <div class="skill-card card-trait mb-trait"><div class="skill-effect-line">コンボ＋1</div>
        <div class="skill-card card-blessing"><div class="skill-effect-line">コンボ＋2</div>''')
        self.assertEqual(row['leader'],'HP ATK')
        self.assertEqual(row['charge'],['技 (必要チャージ: 50) 手札の木属性に付与'])
        self.assertEqual(row['traits'],['コンボ＋1'])

    def test_generic_combo_marker_does_not_double_count(self):
        from ios.catalog import combo
        self.assertEqual(combo(['コンボ＋','コンボ＋2']),2)
        self.assertEqual(combo(['コンボ＋1']),1)
        self.assertEqual(combo(['コンボ数']),0)
        self.assertIsNone(combo(['コンボ＋']))
