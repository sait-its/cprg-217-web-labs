const starterArchive = "UEsDBBQAAAAIACeddl3hlTyWVAAAAHwAAAALABwAY29uZmlnLmpzb25VVAkAA7mZA2u5mQNrdXgLAAEE9QEAAAQUAAAAq+ZSUFDKzCsoLYlPySxSslJQKk7MS0nKr9AHCyrpgOTzS0uwKICIQlQUpRbkF5XE5yXmpoKU5GTmpepCxPSSi8sganITK+LTMnNSi4EqDA24arkAUEsDBBQAAAAIACeddl2Wc+bg4AMAAE8IAAAQABwAcmVwb3J0X3J1bm5lci5weVVUCQADuZkDa7mZA2t1eAsAAQT1AQAABBQAAACFVdtu4zYQfddXTFgEoABb7bZboBHqBZKss+s2iAM7eQoCgZEom41ECiTlC4r99w5JyZaTbesHS0POfc4cibpR2kJuNpEIr38ZJfv3Sq1WQq56UZn+zexNVGpVQ8PsuhIv0J3foxhFV5fLafZ5toCJP6BZVoqKZ1mcaG5UteE0ThqmubTR7fxLdjO7naLqwepHIBjYEPeiWym5TlAmB93ONqlfC6FpEMzkQbd8BHwnjM3UqxfjKOoqSF6YEfm1kqVY0QjwV/ENryb99ezuZj7y56XSNbMTck6Zya2oeWzgnHptyTqp5sawFb6TYLNmsqi4NpMnL3r3neMbLPxruKZ9/pilzFWB1xPS2nL8G4lH7wyXVnNW96bY78TYQrW2U30eRVjdD3D1+AU+pPCV6QJd8gIMzzW3Z9Hl/Sx7mP85vcPOkuXj/XQxXk6vF9OH8f1i/nnsr8YXFxckiqKClxiXFVkeGhQemZtt6icYw/gTFCK3qQ8ewv6cwhX2Hlue8wYhgZVKW+3BbFlVqa2BWhiDpYDSkCutW1T6Yzm/O/M+rN6nh6Ix41ZLD73EJWKGKSBoMDXLd5a+61vsXYQMju4aZkw08Pv3t67IFUcwMcszzR1cqZBNazNEUShzBOH8beV3SvLg3e6sx7LBrhrU5AU9RnXYwX8h4eA3EZZrh9IYRAlNIow3RxEHi7Jpy1LsYIIzStA38c7iQZM/pnBZbdnegNpwvdXozwSQu86GdGEr7BqhAfma5694HjrsTocFJarhkpItGYHk20pIPiHkO1gEZqA8NtPH1FgvckQSBFrGb667C7WlT8QV6FYFfRMXBVHVSkuejzauT1it69ShoceAfgvQzvUYPVFU+S8IJKaphPUGNI5PvLzLzblyqY1CAEwp4KJmQlI/aiE7HOG4XHC3eEyvNjGcTRDxx2Fr1KTk0fFACs0eByD7Znec1ezh9wDjxAH7E4nf4v2nfsq/prDwRwbPkGokoLcXVsD17QxaF+MsGoACF/4WCRLsmnf7jsupeY7bF0bfk4iQpaJkaZkOcGllQAWSA1j1ymUK50hicCCLOIQJabv+D1jBU3nfj6cPz3E8zOmXFNcENqwSBbMC01dl7+aV783Ifynw0aNj5GihZrsw/e9wwmGHTj8NXUdXHLt/UHFQG7QXd+F/bY86b4wHG4PWA1en9p1aD/QgJrgjA1f/SjcnRDPkMJj6B/bvlM0GQFn29IrTdN8n4ForbTyh5BUTtQHT5jl+ojrMnIJhESgDQYOJFb1q2VbVPulS79GJy4FbkPkas8yTVJa5VckyEtJzaEAysjQsUBz9A1BLAwQKAAAAAAAzoIFdAAAAAAAAAAAAAAAACAAcAHNhbmRib3gvVVQJAAMBfA9rAXwPa3V4CwABBPUBAAAEFAAAAFBLAwQKAAAAAAAPoIFdAAAAAAAAAAAAAAAADgAcAHNhbmRib3gvaW5wdXQvVVQJAAO9ew9rvXsPa3V4CwABBPUBAAAEFAAAAFBLAwQKAAAAAAAIoIFdrZNEGgoAAAAKAAAAFwAcAHNhbmRib3gvaW5wdXQvYWxwaGEudHh0VVQJAAOvew9rx3sPa3V4CwABBPUBAAAEFAAAAHNhaXQKc2FkdApQSwMECgAAAAAAD6CBXfxACwcXAAAAFwAAABYAHABzYW5kYm94L2lucHV0L2JldGEudHh0VVQJAAO9ew9rx3sPa3V4CwABBPUBAAAEFAAAAENhbGdhcnkKQWxiZXJ0YQpDYW5hZGEKUEsDBAoAAAAAACeddl0AAAAAAAAAAAAAAAAPABwAc2FuZGJveC9vdXRwdXQvVVQJAAO5mQNruZkDa3V4CwABBPUBAAAEFAAAAFBLAwQUAAAACAAnnXZdAVppDPAIAACXHgAADgAcAHRlc3RfcmVzY3VlLnB5VVQJAAO5mQNruZkDa3V4CwABBPUBAAAEFAAAAM1Z727bOBL/7qfg8kNXvrPVJN3gtgF8QDZ1N7nNJobt65ckEGiZsrWRRYGkkvh8AfYd9g3vSW6GpKw/Vtz00D20QFubHA7n729m6HiVCalJqB46sf34mxJp8Vmo4pPKZ5kUIVflynr7UfNVFsUJ70RSrEjG9DKJZ8RtjuBrp/PT6WQYfLgYk4FZ8IIADwRB15dcieSBe10/Y5KnujM5G1+MpkC4PfOWUMmRWSDzNOXSz9a0c3n9c/Dx4nLYIEzEQlFzwpLCd9rpdOY8IrDiGHhMLtQJSWKlb5SWdz2ixT1PTwh8If8mVyLlXdL/O9F5lvCbUnf/TKxgRfP5yC708MTdSYfAH54+gCxC+fAhliL1Q5Gtva7ZiyN7A4mV4W5PuFN+JjKPjoej6/E0OB1dBNPrX4ZXtGflsLwTVT9zs0t/B7ebSzqGcMYjIXmg4n9x2Cis5SvNNNhaabsDgm23+BPYQ3ldcxs5MFzAO3migUHFCGBDbyvLDcQBnORhrtks4cYgnnVht0f+goa+622pQ5bpHKQSuc5yPZjKnJebmj81l0DTAfy1C9YUKX8MwKkgEqWFbXdUKG1Vkm+JJGfzAC/zeBqKeZwuBjTXUf9H2r2pWO3kzlkAJE6dIXoFPxdSjzLWQM0wKgIQ1NOr7MREeCV+8GvPLLpIidNgHkt01yrDUI1TMIZVBgxT37OWopVz/uoe/nWB5ehra57jD6dZki2Zr5807fpWVqM3TeKUH96m+N/RbQqhtmOJJqcZ122M2G06u03DPTyc/SynXiGws5/mEIiHgeIhkAXL9SLmKUBBabuZEEk1yZQMwTY2vvY5sogMOvnnaDjuT4Zn4+G0Pxpff+ibbOm/f/+eglDIsAwWJ+tHBgnQI/ScyTnw5XNiBQQ54iQhNsjwcBOVfGpz7zHWyy0q+lOOSMjk+kMseaiFBFQgTJF5eTE62yHjvLtdbdgMKNriraQPo0UZOA8siec+ojmtElS9h5v+PF9lyttsafCPjUi8kxpMdHHQ7dWpbGxWyJygTTpnppStOBDiMR8KDm1QrdiTKQoKaA4Pys3nbltoVXymglQEgHw9EoD6FZRHbPdA524B8IMSUV18lKd963z0N/luQI6IkKRQyCWikbrbAjK7sRPR4VMGzobYAXIN7Fg6J6lwIUMel1AMbElYxUqBasRbCE02rQI9d4vIMjlggxEAcDqcTIvYtmH9tx/f05pp0CwlBu41juW7Y54d0xx8ieIHNhlMNDqFS0V3lazc7dQ0aWZIlZ6DE9AvbVtcyvqW03qfsHRiqa1cCWf3IHacakHsXYg8yLiHnMuGonCGY2ZKFjjDMEFMIqYPwrq1da52m78Z0/RMNGCrAktzhks+rULiUYC5GfCnkGc6Fqnah4lfCW0KUbcIMhcmFnVgAr4BJWh4PNFDNcynlvByLMsQo59OLy8MBNOdOEPitiSkU8lCPmPhPS08bkhLn9PheHw9ppBexvGFQPvD9FenbijSKF4QtRR5UiSrUYoYrj1MWl1IUIndhrj1FJ1BYUJ7lcYMhZR51rRiQVerqRvUwyaMoX6pshZuACbWC/ChxQnFHa/zAlC/0glIudcHQLDfBWfWJuQfk+urL3dAXdLS/vWsLNyMCRdW77N+V2QJOwmkfQjpnyZrm01WinpOvguMTxjmY7Bgem+f8n/uAGoBFTLFMRtvasb3aCrSPoAbKQttj2xeLPX7yvtOSZeHtqLXqzjVPKXPjW7AQ759EfUlSxf8TxHmqE2Yg11BCsQrb22TwSVwKjJOv1SSd22SHLaIgkMzRvkDl4olpMrnq9nF999yBRMYf61QuAd5kkPMYCXic/WnuOu4VZ6qOHdlgMN4RhI245BtGVsngmHBLsO+Dji1hhj3G/DraF7oiR3/1vazDmvqFa1nK+iaHDfA2wTduiL2mgZ6gj7k+40xxvP34KFav9kjBVBWQdKnzavxDaRwjg9WkGaO7H7x9dBHMbzdOp7MucqAGykhk0QsTmD2b4fpU5irjsGTtuxZbM6lOfg2kzxK4sVSE4tsRRdFFIt4sq6j9A/YPQtII+PTbwiiC3rTTNk+qzJdFKsmFXZoa+3BL8PhqP/rsH9xNT09m7Z2B+0T4dYq3+RUWLPAVxsN/9fEfE1Sfm7iMzOem/fcm4HXlpSNuWdriD3PGyhNMxD2DjrDIuqcPAbaHyG+i6CAUv1da2Y2T2ZSaKummWF4BGnpXkWhe8rTcIl1vTHPHOMMoQNUVwVwLliyLFsHWPX2pSi2ebliC77rxpfd5xpZc+5lB740DpxdXhAmF/mKQ9Wr9aSV1rPJu2w+v4WXn4UQ3+bDTxSnLPlcfh9/WXq/8m2jNcldRNeAuJRxPxYc4NCDw45l8spHoU+mvIGUphpCDnkmtpqI0KvDxmDTuKQ+bJqYcxTQpKYtcAExFzUkE484I5jyD9oasAHLRd1qpXJ4BqPEjWkGXT9qno8D0xhSsPBN5ZkZNo/s2vbBGJbe0bu7mjnxcjBiccNnxsTJJ+wIAKEAQaFnXzEdLk9cfwOcnuv4SS+uPl5vB9HXvAJtgRtPmskTrpJrM+huH30ItDAqD/EXkChPcKO9k0EAMfhgYQP92XPTPCpi/WQfgIrrFgg8gMNxFFeAc8Xi1IJj+YsRgml9tPPoFNbIIfnP738Q95x1bt/RyRsyNq9LsXlEaH1rr2Ss43RkOBVw+IbUhvRzHJZhvWC38061y++d4XdmX1nekNG2mftUtoY/Q+tYsNwZs3dZ/mBYglX610VLQybQC+p1waTeBe5yODYczsGu8GWIfjrD0gTynWNhMnhc8NpTuxxjG9sZU8oki/3lLJMwa3t0MBiQn6R5/TvNtVhZhccwiOWcnC15eM8B3gcDB0s43mCWQdzjbybW4WXw4mvuHBIrTuCeKPXKZMXf9XIMDTo6nUwoJoK4t7/k0Y+nF5e1FBH39Xxwov91QA6361b+iN5sLOvnO7JByZ5PyMaK8OxkLihv00koJId9y+8Z8HQDoOEZJbpI3unA7YEpCAFUdJA2CDDOg8C1LzboO/8FUEsBAh4DFAAAAAgAJ512XeGVPJZUAAAAfAAAAAsAGAAAAAAAAQAAAKSBAAAAAGNvbmZpZy5qc29uVVQFAAO5mQNrdXgLAAEE9QEAAAQUAAAAUEsBAh4DFAAAAAgAJ512XZZz5uDgAwAATwgAABAAGAAAAAAAAQAAAKSBmQAAAHJlcG9ydF9ydW5uZXIucHlVVAUAA7mZA2t1eAsAAQT1AQAABBQAAABQSwECHgMKAAAAAAAzoIFdAAAAAAAAAAAAAAAACAAYAAAAAAAAABAA7UHDBAAAc2FuZGJveC9VVAUAAwF8D2t1eAsAAQT1AQAABBQAAABQSwECHgMKAAAAAAAPoIFdAAAAAAAAAAAAAAAADgAYAAAAAAAAABAA7UEFBQAAc2FuZGJveC9pbnB1dC9VVAUAA717D2t1eAsAAQT1AQAABBQAAABQSwECHgMKAAAAAAAIoIFdrZNEGgoAAAAKAAAAFwAYAAAAAAABAAAApIFNBQAAc2FuZGJveC9pbnB1dC9hbHBoYS50eHRVVAUAA697D2t1eAsAAQT1AQAABBQAAABQSwECHgMKAAAAAAAPoIFd/EALBxcAAAAXAAAAFgAYAAAAAAABAAAApIGoBQAAc2FuZGJveC9pbnB1dC9iZXRhLnR4dFVUBQADvXsPa3V4CwABBPUBAAAEFAAAAFBLAQIeAwoAAAAAACeddl0AAAAAAAAAAAAAAAAPABgAAAAAAAAAEADtQQ8GAABzYW5kYm94L291dHB1dC9VVAUAA7mZA2t1eAsAAQT1AQAABBQAAABQSwECHgMUAAAACAAnnXZdAVppDPAIAACXHgAADgAYAAAAAAABAAAApIFYBgAAdGVzdF9yZXNjdWUucHlVVAUAA7mZA2t1eAsAAQT1AQAABBQAAABQSwUGAAAAAAgACACrAgAAkA8AAAAA";

export async function resetActivity8(vm) {
  const code = `
import base64, io, sys, zipfile
from pathlib import Path
lab = Path("/home/student/act8")
with zipfile.ZipFile(io.BytesIO(base64.b64decode(sys.stdin.read()))) as archive:
    for item in archive.infolist():
        target = lab / item.filename
        if item.is_dir():
            target.mkdir(parents=True, exist_ok=True)
        else:
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(archive.read(item))
`;
  const result = await vm.exec("python3", ["-c", code], { input: starterArchive, user: "student" });
  if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
}

export async function runActivity8Checks(vm, { onProgress = () => {} } = {}) {
  const names = [
    "Secret Hygiene & Redaction",
    "Missing & Corrupt JSON Handling",
    "Config & Preflight Validation Gate",
    "Non-Overwrite Safety",
    "Honest Exit Codes & Happy Path",
  ];
  const results = [];
  for (const [index, title] of names.entries()) {
    onProgress({ current: index + 1, total: names.length, label: title });
    const code = `
import json, sys
sys.path.insert(0, "/home/student/act8")
import test_rescue
try:
    passed, detail = getattr(test_rescue, "test_${index + 1}_" + [
        "secret_hygiene", "json_exceptions", "validation_gate",
        "no_overwrite", "exit_codes_and_happy_path"
    ][${index}])()
    print(json.dumps({"passed": passed, "detail": detail}))
except Exception as exc:
    print(json.dumps({"passed": False, "detail": str(exc)}))
`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 180000);
    try {
      const result = await vm.exec("python3", ["-c", code], {
        user: "student", cwd: "/home/student/act8", signal: controller.signal,
      });
      if (result.exitCode !== 0) throw new Error(result.stderr || result.stdout);
      results.push({ title, ...JSON.parse(result.stdout) });
    } catch (error) {
      if (!controller.signal.aborted) throw error;
      results.push({ title, passed: false, detail: "Check timed out after 3 minutes." });
    } finally {
      clearTimeout(timer);
    }
  }
  return { results };
}
