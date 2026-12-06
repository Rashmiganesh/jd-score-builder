# encoding: utf-8
# Builds JD-Scorecard-Builder.html: index.html with styles.css and every script inlined,
# so the app runs from a double-click, in any preview pane, or on any static host.
# Run it after editing the source files:  ruby build.rb
dir = __dir__
read = ->(name) { File.read(File.join(dir, name), encoding: 'utf-8') }
html = read.call('index.html')
html = html.sub('<link rel="stylesheet" href="styles.css">') { "<style>\n#{read.call('styles.css')}\n</style>" }
html = html.gsub(/<script src="([^"]+)"><\/script>/) do
  file = Regexp.last_match(1)
  "<script>\n#{read.call(file).gsub('</script', '<\\/script')}\n</script>"
end
File.write(File.join(dir, 'JD-Scorecard-Builder.html'), html, encoding: 'utf-8')
puts "Built JD-Scorecard-Builder.html (#{(html.bytesize / 1024.0).round} KB)"
