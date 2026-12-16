import assert from 'node:assert/strict';
import test from 'node:test';
import { TITLE_SUFFIX, buildPageTitle, MAX_TITLE_LENGTH } from './page-title.ts';

const branded = (name: string) => `${name}${TITLE_SUFFIX}`;

test('known long titles stay within 60 characters and stay descriptive', () => {
  const cases: Array<[string, string]> = [
    ["Days out in Holkham with kids: a parent's guide (2026)", 'Days out in Holkham with kids · Little Weekender'],
    ["Days out in Holt with kids: a parent's guide (2026)", 'Days out in Holt with kids · Little Weekender'],
    ["Things to do in Wymondham with kids: a parent's guide (2026)", 'Things to do in Wymondham with kids · Little Weekender'],
    ['Things to do this weekend in Norfolk with kids', 'This weekend in Norfolk with kids · Little Weekender'],
    ['Family days out in Breckland and Thetford Forest', 'Days out in Breckland and Thetford Forest · Little Weekender'],
    ['Family days out in Great Yarmouth and on the east coast', 'Great Yarmouth & the east coast with kids · Little Weekender'],
    ["Blickling's Woolly Winter Adventure + first late openings", "Blickling's Woolly Winter Adventure · Little Weekender"],
    ['Elf on the Shelf Sea Star Search, SEA LIFE Great Yarmouth', 'Elf on the Shelf Sea Star Search, SEA LIFE Great Yarmouth'],
    ['Christmas Lights Walk, Fairhaven Woodland & Water Garden', 'Christmas Lights Walk, Fairhaven Woodland & Water Garden'],
    ['Santa’s Grotto Under the Sea, SEA LIFE Great Yarmouth', 'Santa’s Grotto Under the Sea, SEA LIFE Great Yarmouth'],
    ['Hunstanton Christmas Lights Switch-On & Elf Trail', 'Hunstanton Christmas Lights Switch-On & Elf Trail'],
    ['Tunnel of Lights, Eaton Park Miniature Railway', 'Tunnel of Lights, Eaton Park Miniature Railway'],
    ['Lantern parade & lights switch-on, Sheringham', 'Lantern parade & lights switch-on, Sheringham'],
    ['Santa at the City of Norwich Aviation Museum', 'Santa at the City of Norwich Aviation Museum'],
    ['Sleeping Beauty, King’s Lynn Corn Exchange', 'Sleeping Beauty, King’s Lynn Corn Exchange'],
    ['Santa by boat, a Santa fun run and a first panto: Fri 11–Thu 17 Dec', 'Santa by boat, a Santa fun run · Little Weekender'],
  ];
  for (const [name, expected] of cases) {
    const before = branded(name);
    assert.ok(before.length > MAX_TITLE_LENGTH, `${name} should start over 60`);
    const after = buildPageTitle(before);
    assert.equal(after, expected);
    assert.ok(after.length <= MAX_TITLE_LENGTH, `${after.length} ${after}`);
  }
});

test('titles that already fit are left alone, including the brand suffix', () => {
  const title = 'Family days out in North Norfolk · Little Weekender';
  assert.ok(title.length <= MAX_TITLE_LENGTH);
  assert.equal(buildPageTitle(title), title);
  assert.equal(buildPageTitle('Events · Little Weekender'), 'Events · Little Weekender');
  assert.equal(buildPageTitle('Little Weekender · Family days out in Norfolk'), 'Little Weekender · Family days out in Norfolk');
});

test('a future title that is far too long is cut on a word boundary', () => {
  const name = 'Norfolk family adventure with music food trails and a very long descriptive name that cannot fit';
  const title = buildPageTitle(branded(name));
  assert.ok(title.length <= MAX_TITLE_LENGTH, title);
  assert.equal(title.endsWith(' '), false);
  assert.match(title, /Norfolk family adventure/);
});
