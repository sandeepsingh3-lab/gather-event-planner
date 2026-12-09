import test from "node:test";
import assert from "node:assert/strict";
import { renderBudgetHtml, renderChecklistHtml, renderScheduleHtml } from "./render.mjs";

test("schedule HTML preserves editable event fields and safely escapes values", () => {
  const html = renderScheduleHtml([{
    time: "4:30 PM", title: "Toast <script>", description: 'Bring "the" cake & candles', durationMins: 20
  }]);

  assert.match(html, /data-plan-field="schedule\.time"/);
  assert.match(html, /data-plan-field="schedule\.title"/);
  assert.match(html, /data-plan-field="schedule\.description"/);
  assert.match(html, /value="Toast &lt;script&gt;"/);
  assert.match(html, /Bring &quot;the&quot; cake &amp; candles/);
  assert.match(html, /data-remove="schedule"/);
  assert.doesNotMatch(html, /<script>/);
});

test("budget HTML keeps category, amount, percentage bar and remove controls", () => {
  const html = renderBudgetHtml([{ name: "Food & drink", amount: 25 }], 100);

  assert.match(html, /data-plan-field="budget\.name"/);
  assert.match(html, /data-plan-field="budget\.amount"/);
  assert.match(html, /Food &amp; drink/);
  assert.match(html, /class="budget-percent">25%/);
  assert.match(html, /class="budget-track-fill"/);
  assert.match(html, /data-remove="budget"/);
});

test("checklist HTML retains checked state, editable text, owner and remove controls", () => {
  const html = renderChecklistHtml([{ text: "Confirm <venue>", owner: "Mastermind", checked: true }]);

  assert.match(html, /class="check-item done"/);
  assert.match(html, /type="checkbox"[^>]*checked/);
  assert.match(html, /data-plan-field="checklist\.text"/);
  assert.match(html, /Confirm &lt;venue&gt;/);
  assert.match(html, /data-plan-field="checklist\.owner"/);
  assert.match(html, /<option selected>Mastermind<\/option>/);
  assert.match(html, /data-remove="checklist"/);
});

test("each section renders its original empty placeholder", () => {
  assert.match(renderScheduleHtml([]), /Workhorse will draft the event flow here/);
  assert.match(renderBudgetHtml([], 100), /Workhorse will balance your budget here/);
  assert.match(renderChecklistHtml([]), /turn the team’s assignments into a checklist/);
});

