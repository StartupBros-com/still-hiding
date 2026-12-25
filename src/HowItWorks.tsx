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
        <p>The textbook formula treats every mistake as equally easy to see, but a missing word hides from almost everyone. We tried it on ten people who had each corrected the same 50 essays, and it came out too low. This app uses a formula adjusted to what people really miss.</p>
        <table>
          <caption>How many mistakes each guess was off by, on average</caption>
          <thead><tr><th scope="col">Guess</th><th scope="col">Short page, about 10 mistakes found</th><th scope="col">Whole essay, about 50 found</th></tr></thead>
          <tbody>
            <tr><th scope="row">“Nothing is left”</th><td>2.1</td><td>10.2</td></tr>
            <tr><th scope="row">Textbook formula</th><td>1.8</td><td>6.9</td></tr>
            <tr className="ours"><th scope="row">This app</th><td>1.5</td><td>4.5</td></tr>
          </tbody>
        </table>
      </div>
      <div>
        <h3>When is it wrong?</h3>
        <p>When people skim. Two people who only glance at a page find the same easy mistakes, and that looks like proof that it is clean. When we cut both readers in our test down to the obvious mistakes, the app guessed less than one mistake was left, on average. The truth was about nine. So the app times both readers, and warns you if either one rushed.</p>
        <p>It may also be wrong about flyers. The essays were by students learning English, and a mistake counted if at least half of the other readers marked it. The adjusted formula was scored on readers and essays it had not been fitted to. Once ten visitors have tried the sample flyer, their result shows how the count has done on it. Data: <a href="https://aclanthology.org/P15-1068/">Bryant and Ng, 2015</a>.</p>
      </div>
    </div>
  </section>
}
