# Security

Please report a vulnerability through **Security, Report a vulnerability** on this repository, and not in a public
issue. You will get an answer within a week.

- The page is static. It loads nothing from other hosts, sets no cookies and sends nothing anywhere. The flood is
  computed on the visitor's device. A content security policy allows only the page's own files.
- The program reads public files over HTTPS from the Copernicus DEM and Sentinel-2 archives on AWS, from Earth Search
  and from NASA POWER. It uses no credentials and stores none.
- Python and npm packages are locked with their hashes, and every GitHub Action is pinned to a commit. CodeQL, pip-audit
  and npm audit run on each push and every week.
- Workflows can only read. The one that publishes the page can publish the page, and nothing else.

## Safety of people

Sayl is not a warning system, and nobody should decide whether a road or a house is safe from it. A mistake in it that
could mislead someone about danger is treated like a vulnerability: report it the same way.
