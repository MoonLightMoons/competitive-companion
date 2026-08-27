import { Sendable } from '../../models/Sendable';
import { htmlToElement } from '../../utils/dom';
import { OJ33ProblemParser } from '../problem/OJ33ProblemParser';
import { HUSTOJSyzojContestParser } from './HUSTOJSyzojContestParser';

export class OJ33ContestParser extends HUSTOJSyzojContestParser {
  protected problemParser = new OJ33ProblemParser();

  public getMatchPatterns(): string[] {
    return OJ33ProblemParser.matchPatterns('contest.php');
  }

  public async parse(url: string, html: string): Promise<Sendable> {
    this.problemParser.contestTitle = this.problemParser.extractContestTitle(htmlToElement(html));
    return super.parse(url, html);
  }
}
