---
layout: page
title: Subjects
description: Writing grouped by subject.
permalink: /writing/tags/
---
{% assign tags = site.tags | sort %}
{% for tag in tags %}
<section class="subject" id="{{ tag[0] | slugify }}">
  <h2>{{ tag[0] }}</h2>
  {% assign posts = tag[1] %}{% include posts.html of=posts %}
</section>
{% endfor %}

<p class="more"><a class="go" href="{{ '/writing/' | relative_url }}">All writing</a></p>
