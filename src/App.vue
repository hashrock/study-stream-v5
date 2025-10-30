<script setup lang="ts">
import ContentAnalyzer from './components/ContentAnalyzer.vue'
</script>

<template>
  <div id="app">
    <ContentAnalyzer />
  </div>
</template>

<style>
* {
  margin: 0;
  padding: 0;
  box-sizing: border-box;
}

body {
  font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif;
  background-color: #f8f9fa;
  color: #333;
  line-height: 1.6;
}

#app {
  min-height: 100vh;
  padding: 20px;
}
</style>
