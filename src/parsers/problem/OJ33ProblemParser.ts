import { Sendable } from '../../models/Sendable';
import { TaskBuilder } from '../../models/TaskBuilder';
import { htmlToElement } from '../../utils/dom';
import { request } from '../../utils/request';
import { Parser } from '../Parser';

export class OJ33ProblemParser extends Parser {
  public static readonly origins = ['http://oj33.cn', 'https://oj33.cn', 'http://www.oj33.cn', 'https://www.oj33.cn'];

  private static readonly contestTitleCache = new Map<string, Promise<string | null>>();

  public contestTitle: string | null = null;

  public getMatchPatterns(): string[] {
    return OJ33ProblemParser.matchPatterns('problem.php');
  }

  public static matchPatterns(page: string): string[] {
    return OJ33ProblemParser.origins.map(origin => `${origin}/${page}*`);
  }

  public async parse(url: string, html: string): Promise<Sendable> {
    const elem = htmlToElement(html);
    const task = new TaskBuilder('OJ33').setUrl(url);

    const titleEl = elem.querySelector('.ui.center.aligned.grid h1, h1.ui.header, h1');
    if (titleEl) {
      let name = titleEl.textContent.trim();
      if (name.startsWith('问题 ')) {
        name = name.substring(3);
      }
      task.setName(name);
    }

    this.parseLimits(html, elem, task);
    this.parseTests(elem, task);
    await this.applyContestGroup(url, elem, task);

    return task.build();
  }

  public extractContestTitle(elem: Element): string | null {
    const sources = [elem.querySelector('h1')?.textContent || '', elem.querySelector('title')?.textContent || ''];

    for (const source of sources) {
      const text = source.replace(/\s+/g, ' ').trim();
      const match =
        /Contest\s*\d+\s*[-–—]\s*(.+?)(?:\s+-\s+\S+)?$/i.exec(text) ||
        /竞赛(?:&作业)?\s*\d*\s*[-–—:：]\s*(.+)$/.exec(text);
      if (!match) {
        continue;
      }

      const title = match[1].replace(/\s+-\s+\S+$/, '').trim();
      if (title && !/^OJ33$/i.test(title)) {
        return title;
      }
    }

    return null;
  }

  private async applyContestGroup(url: string, elem: Element, task: TaskBuilder): Promise<void> {
    if (this.contestTitle) {
      task.setGroup(this.contestTitle);
      return;
    }

    const cid = new URL(url, OJ33ProblemParser.origins[0]).searchParams.get('cid');
    if (!cid) {
      return;
    }

    const localTitle = this.extractContestTitle(elem);
    if (localTitle) {
      task.setGroup(localTitle);
      return;
    }

    const contestUrl = new URL(url, OJ33ProblemParser.origins[0]);
    contestUrl.pathname = contestUrl.pathname.replace(/[^/]*$/, 'contest.php');
    contestUrl.search = `?cid=${encodeURIComponent(cid)}`;
    const key = contestUrl.toString();

    if (!OJ33ProblemParser.contestTitleCache.has(key)) {
      OJ33ProblemParser.contestTitleCache.set(
        key,
        request(key)
          .then(body => this.extractContestTitle(htmlToElement(body)))
          .catch(() => null),
      );
    }

    const contestTitle = await OJ33ProblemParser.contestTitleCache.get(key);
    task.setGroup(contestTitle || `Contest ${cid}`);
  }

  private parseLimits(html: string, elem: Element, task: TaskBuilder): void {
    const memoryEl = elem.querySelector('[fd="memory_limit"]');
    const timeEl = elem.querySelector('[fd="time_limit"]');

    let memoryLimit = this.parseLimitValue(memoryEl, (value, unit) => this.toMegabytes(value, unit));
    let timeLimit = this.parseLimitValue(timeEl, (value, unit) => this.toMilliseconds(value, unit));

    const sources = [html.replace(/&nbsp;/gi, ' '), elem.textContent || ''];
    for (const label of elem.querySelectorAll('.ui.label')) {
      sources.push(label.textContent || '');
    }

    const memoryRe =
      /(?:内存\s*限制|Memory\s*Limit)\s*[:：]?(?:<[^>]+>\s*)*([\d.]+)\s*(?:<[^>]+>\s*)*(GiB|GB|MiB|MB|KiB|KB)/i;
    const timeRe = /(?:时间\s*限制|Time\s*Limit)\s*[:：]?(?:<[^>]+>\s*)*([\d.]+)\s*(?:<[^>]+>\s*)*(毫秒|MS|秒|SEC|S)/i;

    for (const source of sources) {
      if (memoryLimit === null) {
        const match = memoryRe.exec(source);
        if (match) {
          memoryLimit = this.toMegabytes(parseFloat(match[1]), match[2]);
        }
      }
      if (timeLimit === null) {
        const match = timeRe.exec(source);
        if (match) {
          timeLimit = this.toMilliseconds(parseFloat(match[1]), match[2]);
        }
      }
    }

    if (memoryLimit !== null) {
      task.setMemoryLimit(memoryLimit);
    }
    if (timeLimit !== null) {
      task.setTimeLimit(timeLimit);
    }
  }

  private parseLimitValue(el: Element | null, convert: (value: number, unit: string) => number): number | null {
    if (!el) {
      return null;
    }

    const value = parseFloat((el.textContent || '').replace(/,/g, ''));
    if (Number.isNaN(value)) {
      return null;
    }

    return convert(value, el.parentElement?.textContent || '');
  }

  private parseTests(elem: Element, task: TaskBuilder): void {
    const input = elem.querySelector('#sinput')?.textContent;
    const output = elem.querySelector('#soutput')?.textContent;
    if (input != null && output != null) {
      task.addTest(input, output);
      return;
    }

    const blocks = [...elem.querySelectorAll('span.copy')].map(el => el.getAttribute('data-clipboard-text') || '');
    for (let i = 0; i < blocks.length - 1; i += 2) {
      task.addTest(blocks[i], blocks[i + 1]);
    }
  }

  private toMegabytes(value: number, unit: string): number {
    const text = unit.toUpperCase();
    if (text.includes('GB') || text.includes('GIB')) {
      return value * 1024;
    }
    if (text.includes('KB') || text.includes('KIB')) {
      return value / 1024;
    }
    return value;
  }

  private toMilliseconds(value: number, unit: string): number {
    if (/MS|毫秒/i.test(unit)) {
      return value;
    }
    return value * 1000;
  }
}
