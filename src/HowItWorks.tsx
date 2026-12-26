export function HowItWorks() {
  return <section className="how" id="how">
    <h2>Count the mistakes nobody found</h2>
    <p className="lead">Still Hiding is for whoever signs off the flyer, menu or program before paying to print it. Two people read the same page separately, and the app tells you roughly how many mistakes neither of them saw.</p>
    <div className="columns">
      <div>
        <h3>Why not just ask an AI?</h3>
        <p>We asked six to proofread this flyer. Five caught all ten slips in spelling and grammar. None of them caught all three facts that contradict each other. Any checker can tell you what it found. None of them tells you what is left.</p>
      </div>
      <div>
        <h3>How can you count what nobody saw?</h3>
        <p>By how much the two readers overlap. If they keep finding the same mistakes, there are probably not many others. If they keep finding different ones, there must be more. The mathematician George Pólya worked this out for proofreaders in 1976. Biologists count fish the same way.</p>
      </div>
      <div>
        <h3>Why are the marks sealed?</h3>
        <p>The count only works if neither reader saw the other’s marks. So the database, not this page, holds them back until both readers have handed in.</p>
      </div>
    </div>
    <div className="evidence">
      <div>
        <h3>How good is the count?</h3>
        <p>We tried it on tests with a fixed list of known mistakes, where 15 to 50 people each checked the same thing on their own. An average pair missed at least two mistakes in every five.</p>
        <table>
          <caption>Mistakes still hiding after an average pair had read</caption>
          <thead><tr><th scope="col">Test</th><th scope="col">Really left</th><th scope="col">Textbook formula</th><th scope="col">This app</th></tr></thead>
          <tbody>
            <tr><th scope="row">Technical paper</th><td>20</td><td>10</td><td className="ours">15</td></tr>
            <tr><th scope="row">Parking garage plan</th><td>19</td><td>9</td><td className="ours">10</td></tr>
            <tr><th scope="row">Cash machine plan</th><td>17</td><td>10</td><td className="ours">12</td></tr>
            <tr><th scope="row">First bug hunt</th><td>9</td><td>4</td><td className="ours">8</td></tr>
            <tr><th scope="row">Second bug hunt</th><td>18</td><td>1</td><td className="ours">3</td></tr>
          </tbody>
        </table>
        <p>The textbook formula treats every mistake as equally easy to see, but a missing word hides from almost everyone. So on average it guessed too low in every test. This app allows for the difference, and for one reader being sharper than the other. It still guesses low, but it came closer in all five. One guess can be far off, so trust the range. It is meant to hold four times in five. In the first four tests it held 70% to 93% of the time. Two readers with no mistake in common get no number, so those pairs are not counted here.</p>
      </div>
      <div>
        <h3>When is it wrong?</h3>
        <p>When people barely look. In the second bug hunt, 19 of the 49 people found nothing at all, and only one pair in four agreed on anything. For those pairs the range held just 10% of the time.</p>
        <p>When people skim. Two people who only glance at a page find the same easy mistakes, and that looks like proof that it is clean. When we cut both readers in one test down to the obvious mistakes, the app guessed one or two were left, on average. The truth was nine. So the app times both readers, and warns you if either one rushed.</p>
        <p>When people are very careful, it can guess too high. On short pages from student essays it said four were left when it was two.</p>
        <p>None of these was a flyer. Once ten visitors have tried the sample flyer, their result shows how the count has done on it. Data: <a href="https://www.wohlin.eu/stvr95.pdf">paper</a>, <a href="https://lup.lub.lu.se/search/files/2596645/777880.pdf">both plans</a>, <a href="https://doi.org/10.6084/m9.figshare.5808609">first bug hunt</a>, <a href="https://doi.org/10.5281/zenodo.5653341">second</a>, <a href="https://aclanthology.org/P15-1068/">essays</a>. <a href="https://github.com/StartupBros-com/still-hiding/blob/main/study/check.py">Check our sums</a>.</p>
      </div>
    </div>
  </section>
}
